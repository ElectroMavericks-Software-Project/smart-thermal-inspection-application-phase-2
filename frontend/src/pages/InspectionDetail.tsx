import { useState, useRef, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Upload, CheckCircle, Eye, AlertTriangle, ZoomIn, ZoomOut, RotateCcw, Settings, Plus, Minus, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import Layout from "@/components/Layout";

// NOTE: demo fallbacks removed to avoid undefined variables
// import baselineThermalImage from "@/assets/baseline-thermal.jpg";
// import currentThermalImage from "@/assets/current-thermal.jpg";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8080";

// Function to translate Python model class names to user-friendly descriptions
const translateAnomalyClass = (className: string): string => {
  const translations: { [key: string]: string } = {
    'point_overload_yellow': 'Point Overload Potential Faulty',
    'point_overload_red': 'Point Overload Faulty',
    'loose_joint_yellow': 'Loose Joint Potential Faulty',
    'loose_joint_red': 'Loose Joint Faulty'
  };
  
  return translations[className] || className;
};

// Function to determine if an anomaly is critical (red) or potential (yellow)
const getAnomalySeverity = (className: string): 'critical' | 'potential' => {
  return className.includes('_red') ? 'critical' : 'potential';
};

const InspectionDetail = () => {
  const { id, inspectionId } = useParams();
  const navigate = useNavigate();

  // Get current user from localStorage
  const currentUser = JSON.parse(localStorage.getItem("user") || '{}').name || "Unknown User";

  // Initial fetch state
  const [loadingImages, setLoadingImages] = useState(true);

  // Whether *both* baseline & current exist (for comparison UI)
  const [hasExistingImages, setHasExistingImages] = useState<boolean>(false);

  // Track existence of each image explicitly (for redirect decision)
  const [hasBaselineImage, setHasBaselineImage] = useState<boolean | null>(null);
  const [hasCurrentImage, setHasCurrentImage] = useState<boolean | null>(null);

  // Image object-URLs we render
  const [baselineUrl, setBaselineUrl] = useState<string | null>(null);
  const [currentUrl, setCurrentUrl] = useState<string | null>(null);

  // Transformer data
  const [transformerData, setTransformerData] = useState<{
    transformerNo: string;
    poleNo: string;
    region: string;
    inspectedBy: string;
  } | null>(null);

  // Per-image loading/error
  const [baselineLoading, setBaselineLoading] = useState(false);
  const [currentLoading, setCurrentLoading] = useState(false);
  const [baselineError, setBaselineError] = useState<string | null>(null);
  const [currentError, setCurrentError] = useState<string | null>(null);

  // Timestamps for captions
  const [baselineTakenAt, setBaselineTakenAt] = useState<Date | null>(null);
  const [currentTakenAt, setCurrentTakenAt] = useState<Date | null>(null);

  // Upload simulation state (kept as-is for the "else" UI)
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadComplete, setUploadComplete] = useState(false);

  // Zoom and pan state for current image
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [lastMousePos, setLastMousePos] = useState({ x: 0, y: 0 });

  // Settings dialog state
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [confidenceThreshold, setConfidenceThreshold] = useState(50);
  const [showLowConfidenceDetections, setShowLowConfidenceDetections] = useState(false);

  // File input and preview for simulated upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const uploadIntervalRef = useRef<number | null>(null);

  // Anomaly detection results
  const [anomalyResults, setAnomalyResults] = useState<any[]>([]);
  const [anomalyDetectionRun, setAnomalyDetectionRun] = useState<boolean>(false);
  const [showBoundingBoxes, setShowBoundingBoxes] = useState(true);
  
  // AI Analysis state for re-running analysis
  const [aiAnalysisProgress, setAiAnalysisProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [reAnalysisError, setReAnalysisError] = useState<string | null>(null);
  
  // Image dimensions for bounding box calculations
  const [currentImageDimensions, setCurrentImageDimensions] = useState<{width: number, height: number} | null>(null);
  const [imageRenderInfo, setImageRenderInfo] = useState<{
    displayWidth: number,
    displayHeight: number,
    offsetX: number,
    offsetY: number,
    scaleX: number,
    scaleY: number,
    containerWidth: number,
    containerHeight: number
  } | null>(null);

  // Track blob URLs to revoke safely
  const pendingRevoke = useRef<string[]>([]);
  const lastBaselineUrlRef = useRef<string | null>(null);
  const lastCurrentUrlRef = useRef<string | null>(null);
  const lastPreviewUrlRef = useRef<string | null>(null);

  // Keep refs in sync with latest state
  useEffect(() => { lastBaselineUrlRef.current = baselineUrl; }, [baselineUrl]);
  useEffect(() => { lastCurrentUrlRef.current = currentUrl; }, [currentUrl]);
  useEffect(() => { lastPreviewUrlRef.current = previewUrl; }, [previewUrl]);

  // Zoom functions with pan constraint updates
  const handleZoomIn = () => {
    setZoomLevel(prev => {
      const newZoomLevel = Math.min(prev * 1.2, 5);
      // Constrain pan after zoom change
      setTimeout(() => constrainPan(newZoomLevel), 0);
      return newZoomLevel;
    });
  };

  const handleZoomOut = () => {
    setZoomLevel(prev => {
      const newZoomLevel = Math.max(prev / 1.2, 1);
      // Reset pan when zooming out to original size
      if (newZoomLevel <= 1) {
        setPanX(0);
        setPanY(0);
      } else {
        // Constrain pan after zoom change
        setTimeout(() => constrainPan(newZoomLevel), 0);
      }
      return newZoomLevel;
    });
  };

  const handleResetView = () => {
    setZoomLevel(1);
    setPanX(0);
    setPanY(0);
  };

  // Helper function to constrain pan values based on current zoom
  const constrainPan = (currentZoom: number) => {
    if (currentZoom <= 1) {
      setPanX(0);
      setPanY(0);
      return;
    }

    // Estimate container size (aspect ratio 4:3)
    const estimatedWidth = 400; // approximate container width
    const estimatedHeight = 300; // approximate container height (4:3 aspect)
    
    const scaledWidth = estimatedWidth * currentZoom;
    const scaledHeight = estimatedHeight * currentZoom;
    
    const maxPanX = (scaledWidth - estimatedWidth) / 2;
    const maxPanY = (scaledHeight - estimatedHeight) / 2;
    
    setPanX(prev => Math.max(-maxPanX, Math.min(maxPanX, prev)));
    setPanY(prev => Math.max(-maxPanY, Math.min(maxPanY, prev)));
  };

  // Pan functions with boundary constraints
  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomLevel > 1) {
      setIsPanning(true);
      setLastMousePos({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPanning && zoomLevel > 1) {
      const deltaX = e.clientX - lastMousePos.x;
      const deltaY = e.clientY - lastMousePos.y;
      
      // Calculate the scaled image dimensions
      const container = e.currentTarget as HTMLElement;
      const containerRect = container.getBoundingClientRect();
      const scaledWidth = containerRect.width * zoomLevel;
      const scaledHeight = containerRect.height * zoomLevel;
      
      // Calculate maximum pan values to keep image edges within container
      const maxPanX = (scaledWidth - containerRect.width) / 2;
      const maxPanY = (scaledHeight - containerRect.height) / 2;
      
      setPanX(prev => {
        const newPanX = prev + deltaX;
        return Math.max(-maxPanX, Math.min(maxPanX, newPanX));
      });
      
      setPanY(prev => {
        const newPanY = prev + deltaY;
        return Math.max(-maxPanY, Math.min(maxPanY, newPanY));
      });
      
      setLastMousePos({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  // Format caption datetime
  const fmt = (d: Date | null) => (d ? d.toLocaleString(undefined, { hour12: true }) : "");

  // Turn relative media URL into absolute API URL
  const absolutize = (u?: string | null) => {
    if (!u) return null;
    if (/^https?:\/\//i.test(u)) return u;
    return `${API_BASE}${u.startsWith("/") ? "" : "/"}${u}`;
  };

  // Download a URL to an object URL
  async function downloadToObjectUrl(src: string): Promise<string> {
    const resp = await fetch(src, {
      credentials: "omit",
      cache: "no-store",
      headers: { Accept: "image/*" },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  }

  // Show comparison only if both exist
  const canShowComparison = Boolean(baselineUrl && currentUrl);

  // Fetch JSON metadata, then download images as blobs
  useEffect(() => {
    let aborted = false;

    const run = async () => {
      if (!inspectionId) {
        setLoadingImages(false);
        return;
      }
      setBaselineLoading(true);
      setCurrentLoading(true);
      setBaselineError(null);
      setCurrentError(null);

      try {
        const qs = new URLSearchParams({
          inspectionId,
          ...(id ? { transformerNo: id } : {}),
        }).toString();

        const res = await fetch(`${API_BASE}/api/get-inspection?${qs}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        const baselineSrc = absolutize(data?.baselineImage);
        const currentSrc  = absolutize(data?.currentImage);

        // timestamps (if your API returns these)
        if (data?.baselineTimestamp) setBaselineTakenAt(new Date(data.baselineTimestamp));
        if (data?.currentTimestamp)  setCurrentTakenAt(new Date(data.currentTimestamp));

        // existence flags (used for redirect decision)
        const _hasBaseline = Boolean(baselineSrc);
        const _hasCurrent  = Boolean(currentSrc);
        if (!aborted) {
          setHasBaselineImage(_hasBaseline);
          setHasCurrentImage(_hasCurrent);
          setHasExistingImages(_hasBaseline && _hasCurrent);
        }

        // Baseline
        if (baselineSrc) {
          try {
            const blobUrl = await downloadToObjectUrl(baselineSrc);
            if (!aborted) {
              setBaselineUrl(prev => {
                if (prev?.startsWith("blob:")) pendingRevoke.current.push(prev);
                return blobUrl;
              });
              setBaselineLoading(false);
            }
          } catch (e: any) {
            if (!aborted) {
              setBaselineError(e?.message || "Failed to load image");
              setBaselineUrl(null);
              setBaselineLoading(false);
            }
          }
        } else {
          if (!aborted) {
            setBaselineUrl(null);
            setBaselineLoading(false);
          }
        }

        // Current
        if (currentSrc) {
          try {
            const blobUrl = await downloadToObjectUrl(currentSrc);
            if (!aborted) {
              setCurrentUrl(prev => {
                if (prev?.startsWith("blob:")) pendingRevoke.current.push(prev);
                return blobUrl;
              });
              setCurrentLoading(false);
            }
          } catch (e: any) {
            if (!aborted) {
              setCurrentError(e?.message || "Failed to load image");
              setCurrentUrl(null);
              setCurrentLoading(false);
            }
          }
        } else {
          if (!aborted) {
            setCurrentUrl(null);
            setCurrentLoading(false);
          }
        }
      } catch {
        // On API error: treat as "no current image"
        if (!aborted) {
          setHasBaselineImage(null);
          setHasCurrentImage(false);
          setHasExistingImages(false);
          setBaselineLoading(false);
          setCurrentLoading(false);
        }
      } finally {
        if (!aborted) setLoadingImages(false);
      }
    };

    run();
    return () => { aborted = true; };
  }, [id, inspectionId]);

  // Fetch transformer data
  useEffect(() => {
    const fetchTransformerData = async () => {
      if (!id) return;
      try {
        const res = await fetch(`${API_BASE}/api/get-transformer-data?id=${encodeURIComponent(id)}`);
        if (res.ok) {
          const data = await res.json();
          const tf = data?.transformer;
          if (tf) {
            setTransformerData({
              transformerNo: tf.transformerNo || id,
              poleNo: tf.poleNo || "—",
              region: tf.region || "—",
              inspectedBy: "Agent1", // Hardcoded as requested in TransformerDetail
            });
          }
        }
      } catch (error) {
        console.error("Failed to fetch transformer data:", error);
        // Fallback to URL id if API fails
        setTransformerData({
          transformerNo: id,
          poleNo: "—",
          region: "—",
          inspectedBy: "Agent1",
        });
      }
    };
    fetchTransformerData();
  }, [id]);

  // 🔁 Redirect to /thermal-upload when there is NO current image
  useEffect(() => {
    if (loadingImages) return;
    if (hasCurrentImage === false) {
      navigate(`/transformer/${id}/inspection/${inspectionId}/thermal-upload`, { replace: true });
    }
  }, [loadingImages, hasCurrentImage, id, inspectionId, navigate]);

  // Load anomaly detection results
  useEffect(() => {
    if (id && inspectionId) {
      const resultsKey = `anomaly_results_${id}_${inspectionId}`;
      const storedResults = localStorage.getItem(resultsKey);
      if (storedResults) {
        try {
          const parsed = JSON.parse(storedResults);
          setAnomalyResults(parsed.detections || []);
          setAnomalyDetectionRun(true); // Mark that detection has been run
          // Reset image dimensions and render info when loading new results
          setCurrentImageDimensions(null);
          setImageRenderInfo(null);
        } catch (error) {
          console.error('Failed to parse anomaly results:', error);
          setAnomalyDetectionRun(true); // Still mark as run even if parsing failed
        }
      }
    }
  }, [id, inspectionId]);

  // Final cleanup on unmount only
  useEffect(() => {
    return () => {
      // schedule latest urls for revoke
      const latest = [
        lastPreviewUrlRef.current,
        lastBaselineUrlRef.current,
        lastCurrentUrlRef.current,
      ];
      latest.forEach(u => {
        if (u && u.startsWith("blob:")) pendingRevoke.current.push(u);
      });

      // revoke all
      pendingRevoke.current.forEach(u => {
        try { URL.revokeObjectURL(u); } catch {}
      });
      pendingRevoke.current = [];

      if (uploadIntervalRef.current) {
        window.clearInterval(uploadIntervalRef.current);
        uploadIntervalRef.current = null;
      }
    };
  }, []);

  // File picker
  const handlePickFile = () => fileInputRef.current?.click();

  // Handle chosen file (simulated upload)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    const url = URL.createObjectURL(file);
    setPreviewUrl(prev => {
      if (prev?.startsWith("blob:")) pendingRevoke.current.push(prev);
      return url;
    });
    setCurrentTakenAt(new Date());
    startUpload(file);
  };

  // Simulate upload progress for current image
  const startUpload = async (file: File) => {
    setIsUploading(true);
    setUploadProgress(0);
    setUploadComplete(false);

    const blobUrl = URL.createObjectURL(file);
    setCurrentUrl(prev => {
      if (prev?.startsWith("blob:")) pendingRevoke.current.push(prev);
      return blobUrl;
    });

    if (uploadIntervalRef.current) {
      window.clearInterval(uploadIntervalRef.current);
      uploadIntervalRef.current = null;
    }

    const intervalId = window.setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 100) {
          window.clearInterval(intervalId);
          uploadIntervalRef.current = null;
          setIsUploading(false);
          setUploadComplete(true);
          return 100;
        }
        return prev + 10;
      });
    }, 200);

    uploadIntervalRef.current = intervalId;
  };

  // Cancel simulated upload
  const handleCancelUpload = () => {
    if (uploadIntervalRef.current) {
      window.clearInterval(uploadIntervalRef.current);
      uploadIntervalRef.current = null;
    }
    setIsUploading(false);
    setUploadProgress(0);
    setUploadComplete(false);

    setCurrentUrl(prev => {
      if (prev?.startsWith("blob:")) pendingRevoke.current.push(prev);
      return null;
    });
    setPreviewUrl(prev => {
      if (prev?.startsWith("blob:")) pendingRevoke.current.push(prev);
      return null;
    });
    setCurrentTakenAt(null);
  };

  // Run AI Analysis Again function
  const handleRunAIAnalysisAgain = async () => {
    if (!currentUrl || !id || !inspectionId) {
      console.error('Missing required data for AI analysis');
      return;
    }

    console.log('Starting AI analysis again for:', { id, inspectionId });
    
    // Clear any previous analysis error
    setReAnalysisError(null);
    setIsAnalyzing(true);
    setAiAnalysisProgress(0);

    // Clear previous results
    const resultsKey = `anomaly_results_${id}_${inspectionId}`;
    localStorage.removeItem(resultsKey);

    // Simulate progress
    const progressInterval = setInterval(() => {
      setAiAnalysisProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.random() * 15;
      });
    }, 300);

    try {
      // Convert blob URL to file for API
      const response = await fetch(currentUrl);
      const blob = await response.blob();
      
      // Create a File object from the blob
      const file = new File([blob], `inspection_${inspectionId}_current.jpg`, { type: blob.type });
      
      // Create FormData
      const formData = new FormData();
      formData.append('thermalImage', file);
      formData.append('transformerId', id);
      formData.append('inspectionId', inspectionId);
      formData.append('confidenceThreshold', confidenceThreshold.toString());

      console.log('Sending re-analysis request to:', `${API_BASE}/api/analyze-thermal-image`);

      // Add timeout to prevent hanging
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

      // Call the AI analysis API
      const analysisResponse = await fetch(`${API_BASE}/api/analyze-thermal-image`, {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      console.log('Re-analysis response status:', analysisResponse.status);

      if (!analysisResponse.ok) {
        const errorText = await analysisResponse.text();
        console.error('Re-analysis error:', errorText);
        throw new Error(`AI Analysis failed: ${analysisResponse.status} - ${errorText}`);
      }

      const results = await analysisResponse.json();
      console.log('Re-analysis results:', results);
      
      // Clear progress interval and set to 100%
      clearInterval(progressInterval);
      setAiAnalysisProgress(100);
      
      // Update anomaly results
      setAnomalyResults(results.detections || []);
      setAnomalyDetectionRun(true);
      
      // Reset image dimensions and render info to recalculate
      setCurrentImageDimensions(null);
      setImageRenderInfo(null);
      
      // Store results for persistence
      const storageData = {
        detections: results.detections || [],
        analysisDate: new Date().toISOString(),
        transformerId: id,
        inspectionId: inspectionId,
        imageAnalyzed: true,
        reAnalyzed: true,
        analysisTimestamp: Date.now()
      };
      
      localStorage.setItem(resultsKey, JSON.stringify(storageData));
      console.log('Stored re-analysis results:', storageData);
      
      // Show completion for a moment
      setTimeout(() => {
        setIsAnalyzing(false);
        setAiAnalysisProgress(0);
      }, 1000);

    } catch (error) {
      console.error('AI Re-analysis error:', error);
      clearInterval(progressInterval);
      
      if (error.name === 'AbortError') {
        setReAnalysisError('Analysis timeout - please try again');
      } else {
        setReAnalysisError(error instanceof Error ? error.message : 'AI Analysis failed');
      }
      
      setIsAnalyzing(false);
      setAiAnalysisProgress(0);
    }
  };

  if (loadingImages) {
    return (
      <Layout title="Transformer">
        <div className="p-6">
          <div className="text-sm text-muted-foreground">Loading inspection data...</div>
        </div>
      </Layout>
    );
  }

  // If we got here and hasCurrentImage === false, the redirect effect will fire.
  // We still render something quickly (nothing fancy) to avoid a flash.
  if (hasCurrentImage === false) {
    return (
      <Layout title="Transformer">
        <div className="p-6 text-sm text-muted-foreground">Redirecting to upload…</div>
      </Layout>
    );
  }

  // Simple image block with loader and error states
  const ImageBlock = ({
    src,
    alt,
    loading,
    error,
    caption,
  }: {
    src: string | null;
    alt: string;
    loading: boolean;
    error: string | null;
    caption: string;
  }) => (
    <div className="relative rounded-lg overflow-hidden">
      {loading && (
        <div className="aspect-[4/3] w-full animate-pulse rounded-md border bg-muted/40" />
      )}
      {!loading && error && (
        <div className="aspect-[4/3] w-full rounded-md border flex items-center justify-center text-sm text-red-600">
          {error}
        </div>
      )}
      {!loading && !error && src && (
        <img
          src={src}
          alt={alt}
          className="w-full aspect-[4/3] object-cover rounded-md border"
        />
      )}
      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-3 rounded-md bg-black/50 px-2 py-1 text-xs text-white">
        {caption}
      </span>
    </div>
  );

  // Zoomable image block for current image
  const ZoomableImageBlock = ({
    src,
    alt,
    loading,
    error,
    caption,
  }: {
    src: string | null;
    alt: string;
    loading: boolean;
    error: string | null;
    caption: string;
  }) => (
    <div className="relative rounded-lg overflow-hidden">
      {loading && (
        <div className="aspect-[4/3] w-full animate-pulse rounded-md border bg-muted/40" />
      )}
      {!loading && error && (
        <div className="aspect-[4/3] w-full rounded-md border flex items-center justify-center text-sm text-red-600">
          {error}
        </div>
      )}
      {!loading && !error && src && (
        <div 
          className="w-full aspect-[4/3] rounded-md border overflow-hidden cursor-move relative"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <img
            src={src}
            alt={alt}
            className="w-full h-full object-cover"
            style={{
              transform: `scale(${zoomLevel}) translate(${panX / zoomLevel}px, ${panY / zoomLevel}px)`,
              transition: isPanning ? 'none' : 'transform 0.2s ease-out',
              cursor: zoomLevel > 1 ? (isPanning ? 'grabbing' : 'grab') : 'default'
            }}
            draggable={false}
            onLoad={(e) => {
              // Get a the actual image dimensions when it loads
              const img = e.target as HTMLImageElement;
              const tempImg = new Image();
              tempImg.onload = () => {
                const dimensions = {
                  width: tempImg.naturalWidth,
                  height: tempImg.naturalHeight
                };
                console.log('Image dimensions detected:', dimensions);
                setCurrentImageDimensions(dimensions);
                
                // Calculate how the image is actually rendered within the container
                const containerWidth = img.clientWidth;
                const containerHeight = img.clientHeight;
                const imageAspectRatio = tempImg.naturalWidth / tempImg.naturalHeight;
                const containerAspectRatio = containerWidth / containerHeight;
                
                let displayWidth, displayHeight, offsetX, offsetY;
                
                if (imageAspectRatio > containerAspectRatio) {
                  // Image is wider than container - will be cropped horizontally
                  displayHeight = containerHeight;
                  displayWidth = displayHeight * imageAspectRatio;
                  offsetX = (containerWidth - displayWidth) / 2;
                  offsetY = 0;
                } else {
                  // Image is taller than container - will be cropped vertically
                  displayWidth = containerWidth;
                  displayHeight = displayWidth / imageAspectRatio;
                  offsetX = 0;
                  offsetY = (containerHeight - displayHeight) / 2;
                }
                
                const scaleX = displayWidth / tempImg.naturalWidth;
                const scaleY = displayHeight / tempImg.naturalHeight;
                
                const renderInfo = {
                  displayWidth,
                  displayHeight,
                  offsetX,
                  offsetY,
                  scaleX,
                  scaleY,
                  containerWidth,
                  containerHeight
                };
                
                console.log('Image render info:', renderInfo);
                setImageRenderInfo(renderInfo);
              };
              tempImg.src = img.src;
            }}
          />
          {/* Bounding Box Overlay */}
          {showBoundingBoxes && anomalyResults.length > 0 && currentImageDimensions && imageRenderInfo && !isAnalyzing && (
            <div className="absolute inset-0 pointer-events-none">
              {anomalyResults.map((detection, index) => {
                const { bounding_box, class: anomalyClass, confidence } = detection;
                const { x, y, width, height } = bounding_box;
                
                // Filter by confidence threshold
                const isLowConfidence = (confidence * 100) < confidenceThreshold;
                if (isLowConfidence && !showLowConfidenceDetections) {
                  return null;
                }
                
                // Convert from center coordinates (pixels) to container coordinates
                // Roboflow returns center x,y coordinates in image pixel space
                const imageWidth = currentImageDimensions.width;
                const imageHeight = currentImageDimensions.height;
                
                // Convert to image coordinates (top-left)
                const imageLeft = x - width/2;
                const imageTop = y - height/2;
                
                // Scale to rendered image coordinates
                const renderedLeft = imageLeft * imageRenderInfo.scaleX;
                const renderedTop = imageTop * imageRenderInfo.scaleY;
                const renderedWidth = width * imageRenderInfo.scaleX;
                const renderedHeight = height * imageRenderInfo.scaleY;
                
                // Add offset to account for centering within the container
                const containerLeft = renderedLeft + imageRenderInfo.offsetX;
                const containerTop = renderedTop + imageRenderInfo.offsetY;
                
                // Convert to percentages of the actual container
                const leftPercent = (containerLeft / imageRenderInfo.containerWidth) * 100;
                const topPercent = (containerTop / imageRenderInfo.containerHeight) * 100;
                const widthPercent = (renderedWidth / imageRenderInfo.containerWidth) * 100;
                const heightPercent = (renderedHeight / imageRenderInfo.containerHeight) * 100;
                
                const isNormal = anomalyClass.toLowerCase().includes('normal');
                const severity = getAnomalySeverity(anomalyClass);
                
                // Adjust styling based on confidence
                let boxColor, labelColor;
                if (isLowConfidence) {
                  boxColor = 'border-gray-400 bg-gray-400/20 border-dashed';
                  labelColor = 'bg-gray-500 text-white';
                } else if (isNormal) {
                  boxColor = 'border-green-400 bg-green-400/20';
                  labelColor = 'bg-green-500 text-white';
                } else if (severity === 'critical') {
                  boxColor = 'border-red-400 bg-red-400/20';
                  labelColor = 'bg-red-500 text-white';
                } else {
                  boxColor = 'border-yellow-400 bg-yellow-400/20';
                  labelColor = 'bg-yellow-500 text-white';
                }
                
                // Only render if the bounding box is within the visible area
                if (leftPercent >= -10 && leftPercent <= 110 && topPercent >= -10 && topPercent <= 110) {
                  return (
                    <div
                      key={detection.detection_id || index}
                      className={`absolute border-2 ${boxColor} shadow-lg`}
                      style={{
                        left: `${Math.max(0, Math.min(100, leftPercent))}%`,
                        top: `${Math.max(0, Math.min(100, topPercent))}%`,
                        width: `${Math.max(0, Math.min(100, widthPercent))}%`,
                        height: `${Math.max(0, Math.min(100, heightPercent))}%`,
                        transform: `scale(${zoomLevel}) translate(${panX / zoomLevel}px, ${panY / zoomLevel}px)`,
                      }}
                    >
                      <div className={`absolute -top-7 left-0 px-2 py-1 text-xs font-bold rounded shadow-md whitespace-nowrap z-10 ${labelColor}`}>
                        {index + 1}
                      </div>
                    </div>
                  );
                }
                return null;
              })}
            </div>
          )}
          
          {/* AI Analysis Progress Overlay */}
          {isAnalyzing && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded-md">
              <div className="bg-white rounded-lg p-6 shadow-lg max-w-sm w-full mx-4">
                <div className="text-center space-y-4">
                  <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
                  <div>
                    <h3 className="text-lg font-medium text-gray-900">AI Analysis in Progress</h3>
                    <p className="text-sm text-gray-600 mt-1">
                      Analyzing thermal image for anomalies...
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-primary h-2 rounded-full transition-all duration-300" 
                        style={{ width: `${aiAnalysisProgress}%` }}
                      />
                    </div>
                    <div className="text-sm text-gray-600">{Math.round(aiAnalysisProgress)}% complete</div>
                  </div>
                  {reAnalysisError && (
                    <div className="text-sm text-red-600 bg-red-50 p-2 rounded">
                      {reAnalysisError}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-3 rounded-md bg-black/50 px-2 py-1 text-xs text-white">
        {caption}
      </span>
    </div>
  );

  const canShow = hasExistingImages && canShowComparison;

  return (
    <Layout title="Transformer">
      <div className="p-6">
        {/* Custom CSS for sliders */}
        <style>{`
          .slider::-webkit-slider-thumb {
            appearance: none;
            height: 20px;
            width: 20px;
            border-radius: 50%;
            background: #3b82f6;
            border: 2px solid #ffffff;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            cursor: pointer;
          }
          
          .slider::-moz-range-thumb {
            height: 20px;
            width: 20px;
            border-radius: 50%;
            background: #3b82f6;
            border: 2px solid #ffffff;
            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
            cursor: pointer;
            border: none;
          }
          
          .slider::-webkit-slider-track {
            height: 8px;
            border-radius: 4px;
            background: #e5e7eb;
          }
          
          .slider::-moz-range-track {
            height: 8px;
            border-radius: 4px;
            background: #e5e7eb;
            border: none;
          }
        `}</style>
        
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="mb-6">
          {/* Main Inspection Header */}
          <div className="mb-6">
            <div className="flex items-center gap-4 mb-2">
              <Badge variant="secondary" className="gap-2">
                <span className="h-2 w-2 rounded-full bg-primary"></span>
                {inspectionId || "104"}
              </Badge>
              <span className="text-sm text-muted-foreground">
                Last updated: Mon(21), May, 2023 12:55pm
              </span>
            </div>
          </div>

          {/* Inspection Details Card */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <div className="flex items-center gap-4 mb-3">
              <Button
                variant="ghost"
                onClick={() => navigate(`/transformer/${id}`)}
                className="bg-primary text-primary-foreground rounded-lg p-3 flex items-center justify-center w-12 h-12 hover:bg-primary/90"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div>
                <h2 className="text-xl font-semibold text-gray-900">{inspectionId || "000123589"}</h2>
                <p className="text-sm text-gray-600">Mon(21), May, 2023 12:55pm</p>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <div className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-green-500"></span>
                  Completed
                </div>
              </div>
            </div>
            
            {/* Details Grid and Baseline Image in Same Row */}
            <div className="flex items-center justify-between gap-6">
              {/* Left Side - Details Grid */}
              <div className="grid grid-cols-4 gap-3 w-auto">
                <div className="bg-gray-200 rounded-lg px-4 py-2 text-center min-w-[100px]">
                  <div className="text-lg font-bold text-gray-800">{transformerData?.transformerNo || id || "—"}</div>
                  <div className="text-xs font-medium text-gray-700">Transformer No.</div>
                </div>
                <div className="bg-gray-200 rounded-lg px-4 py-2 text-center min-w-[100px]">
                  <div className="text-lg font-bold text-gray-800">{transformerData?.poleNo || "—"}</div>
                  <div className="text-xs font-medium text-gray-700">Pole No.</div>
                </div>
                <div className="bg-gray-200 rounded-lg px-4 py-2 text-center min-w-[100px]">
                  <div className="text-lg font-bold text-gray-800">{transformerData?.region || "—"}</div>
                  <div className="text-xs font-medium text-gray-700">Branch</div>
                </div>
                <div className="bg-gray-200 rounded-lg px-4 py-2 text-center min-w-[100px]">
                  <div className="text-lg font-bold text-gray-800">{transformerData?.inspectedBy || "—"}</div>
                  <div className="text-xs font-medium text-gray-700">Inspected By</div>
                </div>
              </div>
              
              {/* Right Side - Baseline Image Section */}
              <div className="flex items-center gap-3">
                {baselineUrl && (
                  <>
                    <img
                      src={baselineUrl}
                      alt="Baseline preview"
                      className="h-10 w-10 rounded object-cover border"
                    />
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 border-primary">
                          <Eye className="h-4 w-4" />
                          Baseline Image
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-3xl">
                        <DialogHeader>
                          <DialogTitle>Baseline Image</DialogTitle>
                        </DialogHeader>
                        <img
                          src={baselineUrl}
                          alt="Baseline"
                          className="w-full max-h-[75vh] object-contain rounded-md"
                        />
                      </DialogContent>
                    </Dialog>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {canShow ? (
          <div className="mt-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold">Thermal Image Comparison</h2>
              <div className="flex items-center gap-4">
                {/* Anomaly Detection Summary */}
                {anomalyDetectionRun && !isAnalyzing && (
                  <div className="flex items-center gap-2">
                    {(() => {
                      const highConfidenceResults = anomalyResults.filter(detection => (detection.confidence * 100) >= confidenceThreshold);
                      const lowConfidenceResults = anomalyResults.filter(detection => (detection.confidence * 100) < confidenceThreshold);
                      const totalShown = showLowConfidenceDetections ? anomalyResults.length : highConfidenceResults.length;
                      
                      if (totalShown > 0) {
                        return (
                          <>
                            <span className="text-sm text-gray-600">
                              {totalShown} error{totalShown === 1 ? '' : 's'} detected
                              {lowConfidenceResults.length > 0 && !showLowConfidenceDetections && (
                                <span className="text-gray-500 ml-1">
                                  (+{lowConfidenceResults.length} low confidence)
                                </span>
                              )}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setShowBoundingBoxes(!showBoundingBoxes)}
                              className={showBoundingBoxes ? 'bg-primary/10 border-primary/30' : ''}
                            >
                              {showBoundingBoxes ? 'Hide' : 'Show'} Detections
                            </Button>
                          </>
                        );
                      } else {
                        return (
                          <div className="flex items-center gap-2">
                            <CheckCircle className="h-4 w-4 text-green-600" />
                            <span className="text-sm text-green-600 font-medium">
                              No anomalies detected
                              {anomalyResults.length > 0 && (
                                <span className="text-gray-500 ml-1">
                                  (all below {confidenceThreshold}% confidence)
                                </span>
                              )}
                            </span>
                          </div>
                        );
                      }
                    })()}
                  </div>
                )}
                
                {/* AI Analysis Progress */}
                {isAnalyzing && (
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      <span className="text-sm text-primary font-medium">
                        Analyzing... {Math.round(aiAnalysisProgress)}%
                      </span>
                    </div>
                  </div>
                )}
                
                {/* Re-analysis Error */}
                {reAnalysisError && (
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                    <span className="text-sm text-red-600">{reAnalysisError}</span>
                  </div>
                )}
                
                {/* Zoom and Settings Controls */}
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={handleZoomOut} disabled={zoomLevel <= 1}>
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="text-sm min-w-[3rem] text-center">{Math.round(zoomLevel * 100)}%</span>
                  <Button variant="outline" size="sm" onClick={handleZoomIn} disabled={zoomLevel >= 5}>
                    <Plus className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleResetView} disabled={zoomLevel === 1 && panX === 0 && panY === 0}>
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={() => setIsSettingsOpen(true)}
                    className="gap-2 bg-blue-50 border-blue-300 text-blue-700 hover:bg-blue-100 hover:border-blue-400 hover:text-blue-800"
                  >
                    <Settings className="h-4 w-4" />
                  </Button>
                  <Button 
                    variant="outline" 
                    size="sm" 
                    onClick={handleRunAIAnalysisAgain}
                    disabled={isAnalyzing || !currentUrl || currentLoading || currentError !== null}
                    className={`gap-2 ${isAnalyzing ? "bg-primary text-white border-primary" : "bg-green-50 border-green-300 text-green-700 hover:bg-green-100 hover:border-green-400 hover:text-green-800"}`}
                  >
                    <div className={isAnalyzing ? "w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" : ""}>
                      {!isAnalyzing && <Bot className="h-5 w-5" />}
                    </div>
                    {isAnalyzing ? 'Analyzing...' : 'Run Again'}
                  </Button>
                  
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Baseline</CardTitle>
                </CardHeader>
                <CardContent>
                  <ImageBlock
                    src={baselineUrl}
                    alt="Baseline"
                    loading={baselineLoading}
                    error={baselineError}
                    caption={fmt(baselineTakenAt) || "1/8/2025 9:10:18 PM"}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Current</CardTitle>
                    {isAnalyzing ? (
                      <Badge variant="secondary" className="gap-2">
                        <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        Analyzing...
                      </Badge>
                    ) : hasExistingImages && !currentLoading && !currentError && anomalyDetectionRun ? (
                      anomalyResults.length > 0 ? (
                        <Badge variant="destructive" className="gap-2">
                          <AlertTriangle className="h-3 w-3" />
                          {anomalyResults.length} Error{anomalyResults.length === 1 ? '' : 's'} Detected
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-2 bg-green-50 text-green-700 border-green-200">
                          <CheckCircle className="h-3 w-3" />
                          No Issues Detected
                        </Badge>
                      )
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="relative rounded-lg overflow-hidden">
                    <ZoomableImageBlock
                      src={currentUrl}
                      alt="Current"
                      loading={currentLoading}
                      error={currentError}
                      caption={fmt(currentTakenAt) || "5/7/2025 8:34:21 PM"}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Anomaly Detection Results */}
            {anomalyDetectionRun && (
              <div className="mt-8">
                <h3 className="text-lg font-semibold mb-4">AI Detection Results</h3>
                
                {(() => {
                  // Filter detections based on current threshold rules
                  const visibleDetections = anomalyResults.filter(detection => {
                    const isLowConfidence = (detection.confidence * 100) < confidenceThreshold;
                    // Only show high confidence detections, or low confidence if the toggle is enabled
                    return !isLowConfidence || showLowConfidenceDetections;
                  });

                  return visibleDetections.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {visibleDetections.map((detection, index) => {
                        const { class: anomalyClass, confidence, bounding_box } = detection;
                        const translatedClass = translateAnomalyClass(anomalyClass);
                        const severity = getAnomalySeverity(anomalyClass);
                        const isNormal = anomalyClass.toLowerCase().includes('normal');
                        const isLowConfidence = (confidence * 100) < confidenceThreshold;
                        
                        // Adjust styling based on confidence level
                        let cardColor, iconColor, iconBgColor;
                        if (isLowConfidence) {
                          cardColor = 'border-gray-300 bg-gray-50';
                          iconColor = 'text-gray-600';
                          iconBgColor = 'bg-gray-200';
                        } else if (isNormal) {
                          cardColor = 'border-green-200 bg-green-50';
                          iconColor = 'text-green-600';
                          iconBgColor = 'bg-green-100';
                        } else if (severity === 'critical') {
                          cardColor = 'border-red-200 bg-red-50';
                          iconColor = 'text-red-600';
                          iconBgColor = 'bg-red-100';
                        } else {
                          cardColor = 'border-yellow-200 bg-yellow-50';
                          iconColor = 'text-yellow-600';
                          iconBgColor = 'bg-yellow-100';
                        }
                        
                        return (
                          <Card key={detection.detection_id || index} className={`${cardColor} ${isLowConfidence ? 'opacity-80' : ''}`}>
                            <CardContent className="p-4">
                              <div className="flex items-start gap-3">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center ${iconBgColor}`}>
                                  {isNormal ? 
                                    <CheckCircle className={`h-4 w-4 ${iconColor}`} /> : 
                                    <AlertTriangle className={`h-4 w-4 ${iconColor}`} />
                                  }
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-medium text-gray-900">Error {index + 1}</h4>
                                    {isLowConfidence && (
                                      <Badge variant="outline" className="text-xs bg-gray-100 text-gray-600 border-gray-300">
                                        Low
                                      </Badge>
                                    )}
                                  </div>
                                  <p className="text-sm text-gray-700 font-medium">{translatedClass}</p>
                                  <p className="text-sm text-gray-600">
                                    Confidence: {Math.round(confidence * 100)}%
                                    {isLowConfidence && (
                                      <span className="text-gray-500 ml-1">(Below {confidenceThreshold}% threshold)</span>
                                    )}
                                  </p>
                                  <p className="text-xs text-gray-500 mt-1">
                                     • Position: ({Math.round(bounding_box.x)}, {Math.round(bounding_box.y)}) px • 
                                    Size: {Math.round(bounding_box.width)}×{Math.round(bounding_box.height)} px
                                  </p>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  ) : (
                    // Show when no visible anomalies (all filtered out or none detected)
                    <Card className="border-green-200 bg-green-50">
                      <CardContent className="p-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                            <CheckCircle className="h-6 w-6 text-green-600" />
                          </div>
                          <div className="flex-1">
                            <h4 className="font-medium text-green-900 text-lg">
                              {anomalyResults.length > 0 ? 'No High-Confidence Anomalies' : 'No Anomalies Detected'}
                            </h4>
                            <p className="text-green-700 mt-1">
                              {anomalyResults.length > 0 
                                ? `All ${anomalyResults.length} detected anomal${anomalyResults.length === 1 ? 'y is' : 'ies are'} below the ${confidenceThreshold}% confidence threshold.`
                                : 'AI analysis completed successfully. The thermal image shows normal operation with no potential faults detected.'
                              }
                            </p>
                            <p className="text-green-600 text-sm mt-2">
                              {anomalyResults.length > 0
                                ? 'Consider lowering the confidence threshold or enabling low-confidence detections to review these findings.'
                                : 'The transformer appears to be operating within normal thermal parameters.'
                              }
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })()}
              </div>
            )}

            {/* Error Logging and Notes Section */}
            <div className="mt-8 space-y-6">
              {/* Weather Condition */}
              <div className="flex items-center gap-4">
                <div className="space-y-2">
                  <Label htmlFor="weather">Weather Condition</Label>
                  <Select defaultValue="sunny">
                    <SelectTrigger className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sunny">Sunny</SelectItem>
                      <SelectItem value="cloudy">Cloudy</SelectItem>
                      <SelectItem value="rainy">Rainy</SelectItem>
                      <SelectItem value="windy">Windy</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                
              </div>

              {/* Errors Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Errors added by users</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-sm text-muted-foreground">No errors added by users yet.</div>
                  {/* <div className="flex items-center gap-3 p-3 rounded-lg bg-red-50 border border-red-200">
                    <Badge className="bg-red-500 text-white">Error 2</Badge>
                    <span className="text-sm text-gray-600">15/08/2025 10:15 - Mark Henery</span>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-red-50 border border-red-200">
                    <Badge className="bg-red-500 text-white">Error 1</Badge>
                    <span className="text-sm text-gray-600">15/08/2025 10:15 - AI</span>
                  </div> */}
                </CardContent>
              </Card>

              {/* Notes Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <textarea 
                      placeholder="Type here to add notes..."
                      className="w-full min-h-[120px] p-3 border rounded-md resize-none focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <span>{new Date().toLocaleDateString()} - {currentUser}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm">
                          Cancel
                        </Button>
                        <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-md">
                          Confirm
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        ) : (
          // Fallback content if somehow both images aren't present but we didn't redirect
          <div className="max-w-2xl">
            <Card>
              <CardHeader>
                <CardTitle>Maintenance Thermal Image</CardTitle>
              </CardHeader>

              {!isUploading && !uploadComplete && (
                <CardContent className="space-y-6">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Selected preview"
                      className="mx-auto w-full max-h-80 object-contain rounded-md border"
                    />
                  )}

                  <div>
                    <Badge className="mb-2 bg-warning text-warning-foreground">Pending</Badge>
                    <p className="text-sm text-muted-foreground">
                      Upload a maintenance image of the transformer to identify potential issues.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="weather">Weather Condition</Label>
                    <Select defaultValue="sunny">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sunny">Sunny</SelectItem>
                        <SelectItem value="cloudy">Cloudy</SelectItem>
                        <SelectItem value="rainy">Rainy</SelectItem>
                        <SelectItem value="windy">Windy</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <Button className="w-full gap-2" size="lg" onClick={handlePickFile}>
                    <Upload className="h-4 w-4" />
                    Upload maintenance image
                  </Button>

                  <div className="space-y-4">
                    <h3 className="font-medium">Progress</h3>
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        <div className="rounded-full bg-warning p-1">
                          <Upload className="h-3 w-3 text-warning-foreground" />
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium">Thermal Image Upload</div>
                          <div className="text-xs text-muted-foreground">Pending</div>
                        </div>
                        <Badge className="bg-warning text-warning-foreground">Pending</Badge>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="rounded-full bg-muted p-1">
                          <div className="h-3 w-3"></div>
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground">AI Analysis</div>
                          <div className="text-xs text-muted-foreground">Pending</div>
                        </div>
                        <Badge variant="secondary">Pending</Badge>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="rounded-full bg-muted p-1">
                          <div className="h-3 w-3"></div>
                        </div>
                        <div className="flex-1">
                          <div className="text-sm font-medium text-muted-foreground">Thermal Image Review</div>
                          <div className="text-xs text-muted-foreground">Pending</div>
                        </div>
                        <Badge variant="secondary">Pending</Badge>
                      </div>
                    </div>
                  </div>
                </CardContent>
              )}

              {isUploading && (
                <CardContent className="space-y-6">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Preview"
                      className="mx-auto w-full max-h-80 object-contain rounded-md border"
                    />
                  )}

                  <div className="text-center space-y-4">
                    <div>
                      <h3 className="text-lg font-medium">Image uploading.</h3>
                      <p className="text-sm text-muted-foreground">
                        Maintenance image is being uploaded and reviewed.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Progress value={uploadProgress} className="w-full" />
                      <div className="text-sm text-muted-foreground">{uploadProgress}%</div>
                    </div>

                    <Button variant="outline" onClick={handleCancelUpload}>
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              )}

              {uploadComplete && !isUploading && (
                <CardContent className="space-y-6">
                  {currentUrl && (
                    <img
                      src={currentUrl}
                      alt="Uploaded preview"
                      className="mx-auto w-full max-h-80 object-contain rounded-md border"
                    />
                  )}

                  <div className="text-center space-y-4">
                    <CheckCircle className="h-16 w-16 text-success mx-auto" />
                    <div>
                      <h3 className="text-lg font-medium">Upload Complete</h3>
                      <p className="text-sm text-muted-foreground">
                        The maintenance image has been uploaded successfully.
                      </p>
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>
          </div>
        )}

        {/* Settings Dialog */}
        <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-lg text-gray-900">Detection Thresholds</DialogTitle>
            </DialogHeader>
            
            <div className="space-y-6 pt-4">
              {/* Confidence Threshold Section */}
              <div>
                <h3 className="text-base font-medium mb-2">AI Confidence Threshold</h3>
                <p className="text-sm text-gray-600 mb-4">
                  Minimum confidence level (%) required to show anomaly detections.
                </p>
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="10"
                      max="95"
                      step="5"
                      value={confidenceThreshold}
                      onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                      className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
                    />
                    <div className="w-16 text-right">
                      <span className="text-sm font-medium">{confidenceThreshold}%</span>
                    </div>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Permissive (10%)</span>
                    <span>Strict (95%)</span>
                  </div>
                </div>
              </div>

              {/* Show Low Confidence Detections */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-medium">Show Low Confidence Detections</h3>
                  <p className="text-sm text-gray-600">Display detections below confidence threshold with different styling</p>
                </div>
                <Switch
                  checked={showLowConfidenceDetections}
                  onCheckedChange={setShowLowConfidenceDetections}
                  className="data-[state=checked]:bg-primary"
                />
              </div>

              {/* Current Settings Summary */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Current Settings</h4>
                <div className="text-xs text-gray-600 space-y-1">
                  <div>AI confidence: {confidenceThreshold}% minimum</div>
                  <div>Low confidence: {showLowConfidenceDetections ? 'Shown' : 'Hidden'}</div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => {
                    // Reset to defaults
                    setConfidenceThreshold(50);
                    setShowLowConfidenceDetections(false);
                  }}
                  className="px-4"
                >
                  Reset to Defaults
                </Button>
                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setIsSettingsOpen(false)}
                    className="px-6"
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      // Apply the settings (you can add actual logic here)
                      console.log('Applied settings:', {
                        confidenceThreshold,
                        showLowConfidenceDetections
                      });
                      setIsSettingsOpen(false);
                      
                      // Optionally trigger re-analysis with new thresholds
                      // handleRunAIAnalysisAgain();
                    }}
                    className="px-6 bg-primary hover:bg-primary/90"
                  >
                    Apply Settings
                  </Button>
                </div>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
};

export default InspectionDetail;