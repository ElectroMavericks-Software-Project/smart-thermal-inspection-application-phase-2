"""
Quick test script for predictions
Run this after training completes to test your model
"""

from ultralytics import YOLO
from pathlib import Path

def main():
    """Test the trained model on test images"""
    
    # Paths
    model_path = 'runs/train/electrical_fault_detector/weights/best.pt'
    test_images = 'test/images'
    
    print("=" * 60)
    print("Testing Trained Model")
    print("=" * 60)
    
    # Check if model exists
    if not Path(model_path).exists():
        print(f"\n❌ Model not found at: {model_path}")
        print("\nPlease train the model first by running: python train.py")
        return
    
    # Load model
    print(f"\nLoading model: {model_path}")
    model = YOLO(model_path)
    
    # Run predictions
    print(f"Running predictions on: {test_images}\n")
    
    results = model.predict(
        source=test_images,
        conf=0.25,
        save=True,
        project='runs/predict',
        name='test_results',
        exist_ok=True,
        show_labels=True,
        show_conf=True,
        line_width=2,
        save_txt=True,  # Save predictions as text files
        save_conf=True  # Save confidence scores
    )
    
    print("\n" + "=" * 60)
    print("✓ Predictions Complete!")
    print("=" * 60)
    print(f"\nResults saved to: runs/predict/test_results/")
    print(f"Total images processed: {len(results)}")
    print("\nCheck the output folder for:")
    print("  - Annotated images with bounding boxes")
    print("  - Label files (.txt) with detection coordinates")
    
    # Summary statistics
    total_detections = sum(len(r.boxes) for r in results)
    print(f"\nTotal detections: {total_detections}")
    print(f"Average detections per image: {total_detections / len(results):.2f}")
    
    print("\n" + "=" * 60)

if __name__ == '__main__':
    main()
