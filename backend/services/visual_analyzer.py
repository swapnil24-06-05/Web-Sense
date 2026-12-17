import os
import math
from typing import Dict, List, Tuple, Any
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter


def _srgb_to_linear(c: float) -> float:
    c = c / 255.0
    if c <= 0.03928:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def relative_luminance(rgb: Tuple[int, int, int]) -> float:
    r, g, b = rgb
    return 0.2126 * _srgb_to_linear(r) + 0.7152 * _srgb_to_linear(g) + 0.0722 * _srgb_to_linear(b)


def contrast_ratio(rgb1: Tuple[int, int, int], rgb2: Tuple[int, int, int]) -> float:
    l1 = relative_luminance(rgb1)
    l2 = relative_luminance(rgb2)
    lighter = max(l1, l2)
    darker = min(l1, l2)
    return round((lighter + 0.05) / (darker + 0.05), 2)


def rgb_to_hex(rgb: Tuple[int, int, int]) -> str:
    return "#{:02X}{:02X}{:02X}".format(int(rgb[0]), int(rgb[1]), int(rgb[2]))


def generate_saliency_heatmap(img: Image.Image, out_path: str) -> str:
    """
    Generate a visual saliency / attention heatmap PNG overlay using
    edge energy, local colour contrast, and mild center-bias.
    """
    w, h = img.size
    small = img.convert("RGB").resize((min(w, 480), max(1, int(h * min(w, 480) / w))))
    arr = np.asarray(small, dtype=np.float32)

    # Luminance map
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]

    # Gradient magnitude (edge energy)
    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    edges = np.sqrt(gx ** 2 + gy ** 2)

    # Local color pop (distance from mean color)
    mean_rgb = arr.mean(axis=(0, 1), keepdims=True)
    color_pop = np.linalg.norm(arr - mean_rgb, axis=2)

    # Center bias (users naturally fixate near upper-center)
    sh, sw = lum.shape
    yy, xx = np.mgrid[0:sh, 0:sw]
    cx, cy = sw * 0.5, sh * 0.42
    dist2 = ((xx - cx) / (sw * 0.45)) ** 2 + ((yy - cy) / (sh * 0.45)) ** 2
    center_bias = np.exp(-0.5 * dist2)

    saliency = 0.55 * (edges / (edges.max() + 1e-5)) + 0.30 * (color_pop / (color_pop.max() + 1e-5)) + 0.15 * center_bias
    saliency_img = Image.fromarray(np.uint8(np.clip(saliency * 255, 0, 255))).filter(ImageFilter.GaussianBlur(radius=14))
    sal_arr = np.asarray(saliency_img, dtype=np.float32) / 255.0
    sal_arr = (sal_arr - sal_arr.min()) / (sal_arr.max() - sal_arr.min() + 1e-5)

    # Map normalized saliency [0..1] to an RGBA heatmap (blue -> green -> yellow -> red)
    rgba = np.zeros((sh, sw, 4), dtype=np.uint8)
    v = sal_arr
    rgba[:, :, 0] = np.uint8(np.clip((v - 0.35) * 2.0, 0, 1) * 235)  # Red
    rgba[:, :, 1] = np.uint8(np.clip(1.0 - np.abs(v - 0.55) * 2.2, 0, 1) * 220)  # Green
    rgba[:, :, 2] = np.uint8(np.clip((0.55 - v) * 2.0, 0, 1) * 220)  # Blue
    rgba[:, :, 3] = np.uint8(np.clip(v * 185, 15, 185))  # Alpha

    heat = Image.fromarray(rgba, mode="RGBA").resize((w, h), Image.Resampling.BILINEAR)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    heat.save(out_path, format="PNG")
    return out_path


def _detect_ui_blocks(arr: np.ndarray, orig_w: int, orig_h: int) -> List[Dict[str, Any]]:
    """
    Lightweight connected-component / bounding-box detector for UI elements
    using luminance gradients and horizontal/vertical projection slicing.
    """
    sh, sw, _ = arr.shape
    scale_x = orig_w / sw
    scale_y = orig_h / sh

    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    bg_lum = float(np.median(lum))
    bg_rgb = tuple(int(c) for c in np.median(arr.reshape(-1, 3), axis=0))

    # Detect foreground/active pixels that differ from background or have strong edges
    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    active = ((np.abs(lum - bg_lum) > 14) | (gx > 12) | (gy > 12)).astype(np.uint8)

    # Dilate slightly via simple box filter to group nearby text/controls
    mask_img = Image.fromarray(active * 255).filter(ImageFilter.MaxFilter(size=5))
    mask = np.asarray(mask_img) > 128

    # Simple BFS/DFS connected components on downsampled mask
    visited = np.zeros_like(mask, dtype=bool)
    elements: List[Dict[str, Any]] = []

    for y in range(0, sh, 2):
        for x in range(0, sw, 2):
            if mask[y, x] and not visited[y, x]:
                stack = [(y, x)]
                visited[y, x] = True
                min_x, max_x, min_y, max_y = x, x, y, y
                area = 0
                while stack:
                    cy, cx = stack.pop()
                    area += 1
                    if cx < min_x:
                        min_x = cx
                    if cx > max_x:
                        max_x = cx
                    if cy < min_y:
                        min_y = cy
                    if cy > max_y:
                        max_y = cy
                    for ny, nx in ((cy - 2, cx), (cy + 2, cx), (cy, cx - 2), (cy, cx + 2)):
                        if 0 <= ny < sh and 0 <= nx < sw and mask[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            stack.append((ny, nx))

                bw = int((max_x - min_x + 2) * scale_x)
                bh = int((max_y - min_y + 2) * scale_y)
                bx = int(min_x * scale_x)
                by = int(min_y * scale_y)

                if bw < 20 or bh < 10 or (bw > orig_w * 0.96 and bh > orig_h * 0.96):
                    continue

                # Sample interior color vs surrounding background
                patch = arr[min_y : max_y + 1, min_x : max_x + 1]
                if patch.size == 0:
                    continue
                patch_lum = 0.299 * patch[:, :, 0] + 0.587 * patch[:, :, 1] + 0.114 * patch[:, :, 2]
                # Foreground = pixels furthest from bg_lum
                fg_idx = np.argmax(np.abs(patch_lum - bg_lum))
                fg_rgb = tuple(int(c) for c in patch.reshape(-1, 3)[fg_idx])
                med_rgb = tuple(int(c) for c in np.median(patch.reshape(-1, 3), axis=0))

                cr = contrast_ratio(fg_rgb, bg_rgb)
                aspect = bw / max(1, bh)

                if 24 <= bh <= 60 and 60 <= bw <= 360 and aspect >= 1.6:
                    kind = "button_or_input"
                elif bh < 38 and bw > 80:
                    kind = "text_or_heading"
                elif bw > orig_w * 0.55 and bh < 110 and by < orig_h * 0.22:
                    kind = "header_nav"
                else:
                    kind = "container_or_card"

                elements.append(
                    {
                        "kind": kind,
                        "bbox": {"x": bx, "y": by, "w": bw, "h": bh},
                        "fg_hex": rgb_to_hex(fg_rgb),
                        "bg_hex": rgb_to_hex(bg_rgb),
                        "box_hex": rgb_to_hex(med_rgb),
                        "contrast_ratio": cr,
                    }
                )

    # Sort top-to-bottom, keep top 25 most prominent elements
    elements.sort(key=lambda e: (e["bbox"]["y"], e["bbox"]["x"]))
    return elements[:25]


def analyze_screenshot(image_path: str, heatmap_out_path: str) -> Dict[str, Any]:
    """
    Perform computer-vision feature extraction on a UI screenshot.
    Returns image dimensions, detected elements, contrast stats, spacing/alignment
    metrics, and path to the generated saliency heatmap.
    """
    img = Image.open(image_path).convert("RGB")
    orig_w, orig_h = img.size

    # Generate visual saliency heatmap
    generate_saliency_heatmap(img, heatmap_out_path)

    # Downsample for fast CV analysis
    target_w = min(orig_w, 640)
    target_h = max(1, int(orig_h * target_w / orig_w))
    small = img.resize((target_w, target_h), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32)

    elements = _detect_ui_blocks(arr, orig_w, orig_h)

    # Compute global whitespace / visual density
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    bg_lum = float(np.median(lum))
    non_bg_ratio = float(np.mean(np.abs(lum - bg_lum) > 15))

    # Alignment consistency: std-dev of left edges of vertically stacked elements
    x_positions = [e["bbox"]["x"] for e in elements if e["bbox"]["w"] < orig_w * 0.8]
    alignment_variance = float(np.std(x_positions)) if len(x_positions) >= 3 else 0.0

    low_contrast_elements = [e for e in elements if e["contrast_ratio"] < 4.5]
    small_targets = [
        e for e in elements if e["kind"] == "button_or_input" and e["bbox"]["h"] < 44
    ]

    return {
        "width": orig_w,
        "height": orig_h,
        "elements": elements,
        "element_count": len(elements),
        "visual_density": round(non_bg_ratio, 3),
        "alignment_variance": round(alignment_variance, 1),
        "low_contrast_count": len(low_contrast_elements),
        "small_target_count": len(small_targets),
        "low_contrast_elements": low_contrast_elements,
        "small_targets": small_targets,
        "heatmap_path": heatmap_out_path,
    }


def generate_demo_login_screenshot(out_path: str) -> str:
    """
    Generates the exact 'Worked Example' login page screenshot described in Section 6
    of the project PDF:
      - Low text contrast (2.8:1) on subtitle/labels
      - Login button only 30px high (fails 44px touch target)
      - No inline error-message area on the form
    """
    w, h = 960, 620
    img = Image.new("RGB", (w, h), (244, 246, 248))
    draw = ImageDraw.Draw(img)

    # Card container
    card_x0, card_y0, card_x1, card_y1 = 280, 90, 680, 510
    draw.rounded_rectangle([card_x0, card_y0, card_x1, card_y1], radius=8, fill=(255, 255, 255), outline=(226, 232, 240), width=1)

    try:
        font_title = ImageFont.truetype("arial.ttf", 24)
        font_body = ImageFont.truetype("arial.ttf", 14)
        font_small = ImageFont.truetype("arial.ttf", 12)
    except Exception:
        font_title = ImageFont.load_default()
        font_body = ImageFont.load_default()
        font_small = ImageFont.load_default()

    # Title
    draw.text((315, 130), "Sign in to Workspace", fill=(30, 41, 59), font=font_title)
    # Intentionally low contrast subtitle (#9AA5B1 on #FFFFFF -> ~2.5-2.8:1)
    draw.text((315, 166), "Enter your credentials to access your account", fill=(154, 165, 177), font=font_small)

    # Email field
    draw.text((315, 212), "Email address", fill=(148, 163, 184), font=font_small)
    draw.rounded_rectangle([315, 232, 645, 270], radius=4, fill=(255, 255, 255), outline=(203, 213, 225), width=1)
    draw.text((328, 244), "student@university.edu", fill=(160, 170, 180), font=font_body)

    # Password field
    draw.text((315, 294), "Password", fill=(148, 163, 184), font=font_small)
    draw.rounded_rectangle([315, 314, 645, 352], radius=4, fill=(255, 255, 255), outline=(203, 213, 225), width=1)
    draw.text((328, 326), "••••••••••", fill=(160, 170, 180), font=font_body)

    # Intentionally undersized 30px-tall Login button (y=386 to y=416 => 30px height)
    draw.rounded_rectangle([315, 386, 645, 416], radius=4, fill=(59, 130, 246))
    draw.text((460, 393), "Login", fill=(255, 255, 255), font=font_body)

    # Footer link with low contrast
    draw.text((395, 448), "Forgot password? Reset here", fill=(156, 163, 175), font=font_small)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, format="PNG")
    return out_path
