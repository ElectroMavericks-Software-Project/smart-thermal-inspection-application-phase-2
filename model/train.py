"""
YOLOv8 Training Script for Electrical Fault Detection
Runs with defaults when called as:  python model/train.py
You can still override via CLI flags if needed.
"""

from ultralytics import YOLO
from pathlib import Path
import argparse


def train(
    data_yaml: str,
    weights: str = "yolov8n.pt",
    epochs: int = 100,
    imgsz: int = 640,
    batch: int = 8,
    device: str | int = 0,
    project: str = "runs/train",
    name: str = "electrical_fault_detector",
    resume: bool = False,
):
    # Resolve paths
    data_yaml_path = Path(data_yaml).resolve()
    if not data_yaml_path.exists():
        raise FileNotFoundError(f"data.yaml not found at: {data_yaml_path}")

    print("=" * 60)
    print("YOLOv8 Electrical Fault Detection - Training")
    print("=" * 60)
    print(f"Data config : {data_yaml_path}")
    print(f"Weights     : {weights}")
    print(f"Project/Run : {project}/{name}")
    print(f"Device      : {device}")
    print(f"Epochs      : {epochs}")
    print(f"Img size    : {imgsz}")
    print(f"Batch       : {batch}")
    print("=" * 60)

    # Load model
    model = YOLO(weights)

    # Training parameters (kept stable for small/medium datasets)
    params = dict(
        data=str(data_yaml_path),
        epochs=epochs,
        imgsz=imgsz,
        batch=batch,
        patience=50,
        save=True,
        device=device,
        workers=0,                 # 0 avoids DataLoader issues on some Windows setups
        project=project,
        name=name,
        exist_ok=True,
        pretrained=True,
        optimizer="SGD",
        seed=42,
        deterministic=False,
        single_cls=False,
        rect=False,
        cos_lr=False,
        close_mosaic=10,
        resume=resume,
        amp=False,                 # avoids NaNs with tiny batches on some GPUs
        fraction=1.0,
        lr0=0.001,                 # lower than default to stabilize small datasets
        lrf=0.01,
        momentum=0.937,
        weight_decay=0.0005,
        warmup_epochs=3.0,
        warmup_momentum=0.8,
        warmup_bias_lr=0.1,
        # Light augmentations for thermal imagery
        hsv_h=0.01,
        hsv_s=0.5,
        hsv_v=0.3,
        degrees=0.0,
        translate=0.1,
        scale=0.3,
        shear=0.0,
        perspective=0.0,
        flipud=0.0,
        fliplr=0.5,
        mosaic=0.5,
        mixup=0.0,
        copy_paste=0.0,
    )

    # Train
    results = model.train(**params)

    print("\n" + "=" * 60)
    print("Training completed.")
    print("=" * 60)
    print(f"Best weights : {Path(project) / name / 'weights' / 'best.pt'}")
    print(f"Last weights : {Path(project) / name / 'weights' / 'last.pt'}")
    print(f"Artifacts    : {Path(project) / name}")
    return results


def parse_args():
    # All args are optional so script runs without flags
    parser = argparse.ArgumentParser(description="Train YOLOv8 on electrical fault dataset")
    parser.add_argument("--data", type=str, default=str(Path(__file__).parent / "data.yaml"),
                        help="Path to data.yaml")
    parser.add_argument("--weights", type=str, default="yolov8n.pt",
                        help="Base weights (yolov8n/s/m/l/x.pt or a checkpoint)")
    parser.add_argument("--epochs", type=int, default=100, help="Number of epochs")
    parser.add_argument("--imgsz", type=int, default=640, help="Training image size")
    parser.add_argument("--batch", type=int, default=8, help="Batch size")
    parser.add_argument("--device", type=str, default="0", help="GPU index or 'cpu'")
    parser.add_argument("--project", type=str, default="runs/train", help="Project directory")
    parser.add_argument("--name", type=str, default="electrical_fault_detector", help="Run name")
    parser.add_argument("--resume", action="store_true", help="Resume from last checkpoint")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    train(
        data_yaml=args.data,
        weights=args.weights,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        project=args.project,
        name=args.name,
        resume=args.resume,
    )
