"""
YOLOv8 Training Script for Electrical Fault Detection
This script trains a YOLOv8 model to detect various electrical faults.

Classes:
- Full wire overload
- Loose Joint - Faulty
- Loose Joint - Potential
- Point Overload - Faulty
- Normal
"""

from ultralytics import YOLO
import os
from pathlib import Path

def main():
    """Train YOLOv8 model on electrical fault dataset"""
    
    # Get the current directory
    current_dir = Path(__file__).parent.absolute()
    data_yaml = current_dir / 'data.yaml'
    
    print("=" * 60)
    print("YOLOv8 Electrical Fault Detection Training")
    print("=" * 60)
    print(f"\nWorking directory: {current_dir}")
    print(f"Data config: {data_yaml}\n")
    
    # Check if data.yaml exists
    if not data_yaml.exists():
        raise FileNotFoundError(f"data.yaml not found at {data_yaml}")
    
    # Model selection - choose one of these:
    # yolov8n.pt - Nano (fastest, smallest)
    # yolov8s.pt - Small (good balance)
    # yolov8m.pt - Medium (more accurate)
    # yolov8l.pt - Large (very accurate)
    # yolov8x.pt - XLarge (most accurate, slowest)
    
    model_size = 'yolov8n.pt'  # Change this to use a different model size
    
    print(f"Loading YOLOv8 model: {model_size}")
    model = YOLO(model_size)
    
    # Training parameters
    training_params = {
        'data': str(data_yaml),           # Path to data.yaml
        'epochs': 100,                     # Number of training epochs
        'imgsz': 640,                      # Image size (already preprocessed to 640)
        'batch': 8,                        # Batch size (reduced to avoid instability)
        'patience': 50,                    # Early stopping patience
        'save': True,                      # Save checkpoints
        'device': 0,                       # GPU device (use 'cpu' if no GPU)
        'workers': 0,                      # Number of worker threads (0 = no multiprocessing)
        'project': 'runs/train',           # Project directory
        'name': 'electrical_fault_detector', # Experiment name
        'exist_ok': True,                  # Overwrite existing experiment
        'pretrained': True,                # Use pretrained weights
        'optimizer': 'SGD',                # Optimizer (SGD is more stable than Adam for small datasets)
        'verbose': True,                   # Verbose output
        'seed': 42,                        # Random seed for reproducibility
        'deterministic': False,            # Disable deterministic mode (can cause issues)
        'single_cls': False,               # Train as single-class (we have 5 classes)
        'rect': False,                     # Rectangular training
        'cos_lr': False,                   # Cosine learning rate scheduler
        'close_mosaic': 10,                # Disable mosaic augmentation for final epochs
        'resume': False,                   # Resume from last checkpoint
        'amp': False,                      # Disable AMP (can cause NaN with small batch)
        'fraction': 1.0,                   # Dataset fraction to train on
        'profile': False,                  # Profile ONNX and TensorRT speeds
        'freeze': None,                    # Freeze layers (None or list of layer indices)
        'lr0': 0.001,                      # Initial learning rate (reduced from default 0.01)
        'lrf': 0.01,                       # Final learning rate factor
        'momentum': 0.937,                 # SGD momentum
        'weight_decay': 0.0005,            # Weight decay
        'warmup_epochs': 3.0,              # Warmup epochs
        'warmup_momentum': 0.8,            # Warmup momentum
        'warmup_bias_lr': 0.1,             # Warmup bias learning rate
        # Data augmentation parameters (reduced for stability)
        'hsv_h': 0.01,                     # HSV-Hue augmentation (reduced)
        'hsv_s': 0.5,                      # HSV-Saturation augmentation (reduced)
        'hsv_v': 0.3,                      # HSV-Value augmentation (reduced)
        'degrees': 0.0,                    # Rotation degrees
        'translate': 0.1,                  # Translation
        'scale': 0.3,                      # Scaling (reduced)
        'shear': 0.0,                      # Shear
        'perspective': 0.0,                # Perspective
        'flipud': 0.0,                     # Flip up-down probability
        'fliplr': 0.5,                     # Flip left-right probability
        'mosaic': 0.5,                     # Mosaic augmentation probability (reduced)
        'mixup': 0.0,                      # Mixup augmentation probability
        'copy_paste': 0.0,                 # Copy-paste augmentation probability
    }
    
    print("\nTraining Configuration:")
    print("-" * 60)
    for key, value in training_params.items():
        print(f"  {key:20s}: {value}")
    print("-" * 60)
    print("\nStarting training... This may take a while.\n")
    
    # Train the model
    try:
        results = model.train(**training_params)
        
        print("\n" + "=" * 60)
        print("Training Completed Successfully!")
        print("=" * 60)
        print(f"\nBest model saved at: runs/train/electrical_fault_detector/weights/best.pt")
        print(f"Last model saved at: runs/train/electrical_fault_detector/weights/last.pt")
        print(f"\nResults saved in: runs/train/electrical_fault_detector/")
        print("\nYou can find:")
        print("  - Training metrics and plots")
        print("  - Confusion matrix")
        print("  - Validation results")
        print("  - Model weights")
        
    except Exception as e:
        print(f"\n❌ Error during training: {e}")
        raise

if __name__ == '__main__':
    main()
