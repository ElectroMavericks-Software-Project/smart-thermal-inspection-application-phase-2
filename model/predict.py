"""
YOLOv8 Prediction Script for Electrical Fault Detection
- Runs inference on a single image or a folder
- Optionally saves annotated images
- Optionally writes per-image JSON detection metadata
"""

from ultralytics import YOLO
from pathlib import Path
import argparse
import json
import time


def _to_float_list(x):
    return [float(v) for v in x]


def _export_json(results, out_dir: Path):
    """
    Write one JSON file per input image with detections and metadata.
    """
    out_dir.mkdir(parents=True, exist_ok=True)

    for res in results:
        boxes = res.boxes
        names = getattr(res, "names", None)  # class id -> name
        img_path = Path(res.path) if getattr(res, "path", None) else None
        img_name = img_path.stem if img_path else f"image_{int(time.time() * 1000)}"
        img_json = {
            "image": {
                "file_name": img_path.name if img_path else None,
                "path": str(img_path) if img_path else None,
                "width": int(res.orig_shape[1]),
                "height": int(res.orig_shape[0]),
            },
            "detections": [],
            "meta": {
                "model_names": names,
                "speed_ms": dict(res.speed) if hasattr(res, "speed") else None
            },
        }

        if boxes is not None and len(boxes) > 0:
            for b in boxes:
                cls_id = int(b.cls[0]) if b.cls is not None else -1
                cls_name = names.get(cls_id) if isinstance(names, dict) else None
                conf = float(b.conf[0]) if b.conf is not None else None
                xyxy = _to_float_list(b.xyxy[0].tolist())
                xywh = [
                    (xyxy[0] + xyxy[2]) / 2.0,
                    (xyxy[1] + xyxy[3]) / 2.0,
                    xyxy[2] - xyxy[0],
                    xyxy[3] - xyxy[1],
                ]
                img_json["detections"].append(
                    {
                        "class_id": cls_id,
                        "class_name": cls_name,
                        "confidence": conf,
                        "bbox_xyxy": xyxy,
                        "bbox_xywh": xywh,
                    }
                )

        json_path = out_dir / f"{img_name}.json"
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(img_json, f, indent=2)


def run(weights: str,
        source: str,
        conf: float = 0.25,
        save_img: bool = True,
        save_json: bool = False,
        project: str = "runs/predict",
        name: str = "electrical_fault_predictions",
        line_width: int = 2):
    """
    Run inference using Ultralytics YOLO.
    """
    print("=" * 60)
    print("YOLOv8 Electrical Fault Detection - Inference")
    print("=" * 60)

    weights_path = Path(weights)
    if not weights_path.exists():
        print(f"Error: weights not found: {weights_path}")
        return 1

    source_path = Path(source)
    if not source_path.exists():
        print(f"Error: source not found: {source_path}")
        return 1

    print(f"\nLoading model: {weights_path}")
    model = YOLO(str(weights_path))

    print(f"Running on source: {source_path}")
    results = model.predict(
        source=str(source_path),
        conf=conf,
        save=save_img,
        project=project,
        name=name,
        exist_ok=True,
        show_labels=True,
        show_conf=True,
        line_width=line_width
    )

    # Determine run output directory
    if results and hasattr(results[0], "save_dir") and results[0].save_dir:
        run_dir = Path(results[0].save_dir)
    else:
        run_dir = Path(project) / name

    if save_json:
        json_out = run_dir / "json"
        print(f"Writing JSON metadata to: {json_out}")
        _export_json(results, json_out)

    # Print a short text summary
    total_imgs = len(results)
    total_boxes = sum(int(len(r.boxes)) for r in results)
    print("\n" + "-" * 60)
    print("Summary")
    print("-" * 60)
    print(f"Images processed : {total_imgs}")
    print(f"Total detections : {total_boxes}")
    print(f"Run directory    : {run_dir}")
    if save_img:
        print("Saved annotated images under the run directory.")
    if save_json:
        print("Saved per-image JSON files under run_directory/json/")
    print("=" * 60)
    return 0


def parse_args():
    parser = argparse.ArgumentParser(
        description="YOLOv8 Electrical Fault Detection Prediction"
    )
    parser.add_argument(
        "--weights",
        type=str,
        required=True,
        help="Path to trained weights .pt"
    )
    parser.add_argument(
        "--source",
        type=str,
        required=True,
        help="Path to an image file or a folder"
    )
    parser.add_argument(
        "--conf",
        type=float,
        default=0.25,
        help="Confidence threshold (0-1)"
    )
    parser.add_argument(
        "--save-img",
        action="store_true",
        help="Save annotated images"
    )
    parser.add_argument(
        "--save-json",
        action="store_true",
        help="Export per-image JSON detection metadata"
    )
    parser.add_argument(
        "--project",
        type=str,
        default="runs/predict",
        help="Root output directory"
    )
    parser.add_argument(
        "--name",
        type=str,
        default="electrical_fault_predictions",
        help="Run name (subfolder under project)"
    )
    parser.add_argument(
        "--line-width",
        type=int,
        default=2,
        help="Bounding box line width on saved images"
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    exit_code = run(
        weights=args.weights,
        source=args.source,
        conf=args.conf,
        save_img=args.save_img,
        save_json=args.save_json,
        project=args.project,
        name=args.name,
        line_width=args.line_width
    )
    raise SystemExit(exit_code)
