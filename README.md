# Phase 2

This project Phase 2 implements a smart thermal inspection system using YOLOv8 for detecting and classifying various electrical faults in transformer thermal images. The system provides a web-based interface for side-by-side comparison of baseline and current thermal readings, complete with bounding box overlays, confidence scores, and detailed fault reporting.

## 1) System Overview

Our Smart Thermal Inspection system is designed to automate the process of identifying electrical faults using thermal imagery. At its core, an AI comparison engine powered by a fine-tuned YOLOv8 object detector analyzes thermal images for six predefined fault classes.

**Key Features:**

*   **AI Comparison Engine:** Used YOLOv8, fine-tuned on a custom dataset of thermal images, to accurately detect and classify faults.
*   **Frontend:** A user-friendly web-based interface allows for side-by-side viewing of "Baseline" and "Current" thermal images. It features interactive overlays for bounding boxes, class labels, and confidence scores.
*   **Outputs:** The system generates per-image JSON files containing detailed detection information (bounding boxes, classes, confidence scores). Additionally, it provides a pairwise comparison summary highlighting changed, missing, or new faults between baseline and current inspections.

## 2) Detection Approach

### Why YOLOv8?

YOLOv8 was selected for its optimal balance of speed, accuracy, and ease of use.

*   **Fast & Real-time:** Capable of real-time performance on common GPUs and CPUs, making it suitable for practical inspection scenarios.
*   **Accurate:** Delivers high detection accuracy for various object detection tasks.
*   **Easy to Train:** Streamlined process for training on custom datasets and classes.
*   **Small Dataset Performance:** Works effectively with smaller datasets when combined with robust data augmentation techniques.

### Data & Labels

The training and validation data consist of thermal images paired with YOLO-format text labels. Each label specifies the class, center coordinates (x, y), width, and height of the bounding box, all normalized. The dataset is split into training and validation sets to ensure robust performance evaluation on unseen images.

### Training

Training involves fine-tuning a pretrained YOLOv8 checkpoint on our custom thermal image dataset.

*   **Starting Point:** Used a pretrained YOLOv8 model as a base to leverage learned features.
*   **Augmentations:** A comprehensive suite of augmentation techniques is applied during training to enhance model robustness and generalize better to real-world variations. These include:
    *   Horizontal and vertical flips
    *   Small rotations
    *   Scale jitter
    *   Color and brightness adjustments
    *   Mosaic and Mixup (creating composite images for diverse contexts)
    These augmentations are carefully chosen to create realistic variations without distorting thermal fault patterns.

### Results (Validation)

Initial validation results show approximately **84% overall performance** (a mix of mAP, precision, and recall). Qualitatively, the model consistently generates bounding boxes that accurately delineate hotspots and connectors, with labels aligning well with expected fault patterns.

### Known Limitations

*   **Class Imbalance:** Some fault classes may have fewer samples, leading to potential bias.
*   **Borderline Cases:** Distinguishing between "Potential" and "Faulty" states can be challenging in certain ambiguous scenarios.

**Planned Improvements:** Address these limitations by adding more labeled samples, implementing balanced sampling strategies, and developing targeted augmentations for under-represented classes.

## 3) Setup & Run Instructions

### Requirements

*   Python 3.10+
*   PyTorch (CUDA is optional but recommended for faster training/inference)
*   Ultralytics YOLOv8
*   OpenCV-Python
*   Matplotlib
*   Numpy
*   Pandas

### Installation

1.  **Create a Virtual Environment (recommended):**

    ```bash
    python -m venv .venv
    source .venv/bin/activate # On Windows: .venv\Scripts\activate
    ```

2.  **Install Dependencies:**

    ```bash
    pip install --upgrade pip
    pip install ultralytics==8.* opencv-python matplotlib numpy pandas
    ```

3.  **Verify Installation:**

    ```bash
    yolo --help
    ```

### Train Model

You can train the YOLOv8 model using either the Ultralytics CLI or our custom training script.

**Using Ultralytics CLI (single line):**

```bash
yolo detect train model=yolov8n.pt data=configs/thermal.yaml imgsz=640 epochs=100 batch=16
```

**Using our script:**

```bash
python scripts/train_yolo.py --cfg configs/thermal.yaml --epochs 100 --batch 16 --imgsz 640
```

### Inference

Run inference on a single image or a folder of images to get detections. This will save images with bounding box overlays and export per-image JSON detection metadata.

```bash
python scripts/infer_yolo.py \
  --weights weights/yolov8n_thermal.pt \
  --source data/images/val \
  --save-json --save-img
```
s
### Baseline vs Current Comparison

This script compares pairs of images (e.g., a baseline thermal image against a current one) to identify changes in fault status. It requires a CSV file mapping baseline and current image paths.

```bash
python scripts/compare_pairs.py --pairs pairs.csv --out out/pairs_report.json
```