"""
YOLOv8 Prediction Script for Electrical Fault Detection
Use this script to make predictions on new images using your trained model.
"""

from ultralytics import YOLO
import cv2
from pathlib import Path
import argparse

# Class names
CLASS_NAMES = [
    'Full wire overload',
    'Loose Joint - Faulty', 
    'Loose Joint - Potential',
    'Point Overload - Faulty',
    'normal'
]

def predict_image(model_path, image_path, conf_threshold=0.25, save_results=True):
    """
    Make predictions on a single image
    
    Args:
        model_path: Path to the trained model (.pt file)
        image_path: Path to the image to predict
        conf_threshold: Confidence threshold for predictions
        save_results: Whether to save annotated images
    """
    
    print("=" * 60)
    print("YOLOv8 Electrical Fault Detection - Prediction")
    print("=" * 60)
    
    # Load the trained model
    print(f"\nLoading model from: {model_path}")
    model = YOLO(model_path)
    
    # Make prediction
    print(f"Analyzing image: {image_path}")
    results = model.predict(
        source=image_path,
        conf=conf_threshold,
        save=save_results,
        project='runs/predict',
        name='electrical_fault_predictions',
        exist_ok=True,
        show_labels=True,
        show_conf=True,
        line_width=2
    )
    
    # Display results
    print("\n" + "-" * 60)
    print("Detection Results:")
    print("-" * 60)
    
    for result in results:
        boxes = result.boxes
        
        if len(boxes) == 0:
            print("No faults detected - Image appears normal")
        else:
            print(f"\nDetected {len(boxes)} fault(s):\n")
            
            for i, box in enumerate(boxes):
                # Get box info
                cls = int(box.cls[0])
                conf = float(box.conf[0])
                xyxy = box.xyxy[0].tolist()
                
                class_name = CLASS_NAMES[cls]
                
                print(f"  {i+1}. {class_name}")
                print(f"     Confidence: {conf:.2%}")
                print(f"     Location: [{xyxy[0]:.1f}, {xyxy[1]:.1f}, {xyxy[2]:.1f}, {xyxy[3]:.1f}]")
                print()
    
    if save_results:
        print("-" * 60)
        print(f"✓ Annotated image saved to: runs/predict/electrical_fault_predictions/")
    
    print("=" * 60)
    
    return results


def predict_folder(model_path, folder_path, conf_threshold=0.25):
    """
    Make predictions on all images in a folder
    
    Args:
        model_path: Path to the trained model (.pt file)
        folder_path: Path to folder containing images
        conf_threshold: Confidence threshold for predictions
    """
    
    print("=" * 60)
    print("YOLOv8 Electrical Fault Detection - Batch Prediction")
    print("=" * 60)
    
    # Load the trained model
    print(f"\nLoading model from: {model_path}")
    model = YOLO(model_path)
    
    # Make predictions on all images in folder
    print(f"Processing all images in: {folder_path}\n")
    results = model.predict(
        source=folder_path,
        conf=conf_threshold,
        save=True,
        project='runs/predict',
        name='electrical_fault_predictions_batch',
        exist_ok=True,
        show_labels=True,
        show_conf=True,
        line_width=2
    )
    
    print(f"\n✓ Processed {len(results)} images")
    print(f"✓ Results saved to: runs/predict/electrical_fault_predictions_batch/")
    print("=" * 60)
    
    return results


def main():
    """Main function with command-line interface"""
    
    parser = argparse.ArgumentParser(description='YOLOv8 Electrical Fault Detection Prediction')
    parser.add_argument('--model', type=str, 
                       default='runs/train/electrical_fault_detector/weights/best.pt',
                       help='Path to trained model weights')
    parser.add_argument('--source', type=str, required=True,
                       help='Path to image or folder to predict')
    parser.add_argument('--conf', type=float, default=0.25,
                       help='Confidence threshold (0-1)')
    parser.add_argument('--save', action='store_true', default=True,
                       help='Save annotated images')
    
    args = parser.parse_args()
    
    # Check if source is file or folder
    source_path = Path(args.source)
    
    if not source_path.exists():
        print(f"❌ Error: {args.source} does not exist!")
        return
    
    if source_path.is_file():
        # Single image prediction
        predict_image(args.model, args.source, args.conf, args.save)
    elif source_path.is_dir():
        # Batch prediction on folder
        predict_folder(args.model, args.source, args.conf)
    else:
        print(f" Error: {args.source} is not a valid file or folder!")


if __name__ == '__main__':
    main()
