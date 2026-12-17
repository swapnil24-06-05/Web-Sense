import os
import re
import time
from typing import Dict, List, Any, Optional, Tuple
import httpx
from bs4 import BeautifulSoup
from PIL import Image, ImageDraw, ImageFont
from playwright.async_api import async_playwright
from services.visual_analyzer import contrast_ratio, rgb_to_hex


def _parse_css_rgb(css_color: str) -> Optional[Tuple[int, int, int]]:
    if not css_color:
        return None
    m = re.match(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)", css_color)
    if not m:
        return None
    alpha = float(m.group(4)) if m.group(4) is not None else 1.0
    if alpha < 0.05:
        return None
    return (int(m.group(1)), int(m.group(2)), int(m.group(3)))


async def capture_live_url(url: str, screenshot_out: str, viewport: str = "desktop") -> Dict[str, Any]:
    """
    Accesses the live URL using headless Chromium (Playwright), waits for the page
    to render, captures a real screenshot, and extracts live DOM + computed styles +
    exact element bounding boxes.
    """
    if not url.startswith(("http://", "https://")):
        url = "https://" + url

    vp_w, vp_h = (390, 844) if viewport == "mobile" else (1280, 800)
    t0 = time.perf_counter()

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": vp_w, "height": vp_h},
            device_scale_factor=1,
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        )
        page = await context.new_page()
        await page.goto(url, wait_until="domcontentloaded", timeout=20000)
        try:
            await page.wait_for_load_state("networkidle", timeout=6000)
        except Exception:
            pass
        await page.wait_for_timeout(450)

        load_ms = int((time.perf_counter() - t0) * 1000)
        final_url = page.url
        html = await page.content()

        os.makedirs(os.path.dirname(screenshot_out), exist_ok=True)
        await page.screenshot(path=screenshot_out, full_page=False)

        live_metrics = await page.evaluate(
            """() => {
                function effectiveBg(el) {
                    let cur = el;
                    while (cur) {
                        const bg = getComputedStyle(cur).backgroundColor;
                        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
                            return bg;
                        }
                        cur = cur.parentElement;
                    }
                    return 'rgb(255, 255, 255)';
                }

                const vw = window.innerWidth;
                const vh = window.innerHeight;
                const horizontalOverflow = document.documentElement.scrollWidth > vw + 2;
                const domNodeCount = document.querySelectorAll('*').length;

                const targets = [];
                const els = document.querySelectorAll('button, a, input, select, textarea, h1, h2, h3, p, label');
                for (const el of els) {
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 4 || rect.height < 4) continue;
                    if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) continue;
                    const cs = getComputedStyle(el);
                    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;

                    const tag = el.tagName.toLowerCase();
                    const isInteractive = ['button', 'a', 'input', 'select', 'textarea'].includes(tag) || el.getAttribute('role') === 'button';
                    const text = (el.innerText || el.value || el.getAttribute('placeholder') || el.getAttribute('aria-label') || '').trim().slice(0, 50);

                    targets.push({
                        tag,
                        is_interactive: isInteractive,
                        text,
                        bbox: {
                            x: Math.max(0, Math.round(rect.left)),
                            y: Math.max(0, Math.round(rect.top)),
                            w: Math.round(rect.width),
                            h: Math.round(rect.height),
                        },
                        color: cs.color,
                        bg_color: effectiveBg(el),
                        font_size: parseFloat(cs.fontSize) || 14,
                    });
                    if (targets.length >= 60) break;
                }

                return {
                    horizontal_overflow: horizontalOverflow,
                    scroll_width: document.documentElement.scrollWidth,
                    viewport_width: vw,
                    dom_node_count: domNodeCount,
                    targets,
                    special_boxes: (() => {
                        const boxes = {};
                        const boxOf = (el) => {
                            if (!el) return null;
                            const r = el.getBoundingClientRect();
                            if (r.width < 4 || r.height < 4) return null;
                            return { x: Math.max(0, Math.round(r.left)), y: Math.max(0, Math.round(r.top)), w: Math.round(r.width), h: Math.round(r.height) };
                        };
                        const badImg = Array.from(document.querySelectorAll('img')).find(i => !i.hasAttribute('alt') || i.getAttribute('alt').trim() === '');
                        if (badImg) boxes.missing_alt = boxOf(badImg);
                        const unlab = Array.from(document.querySelectorAll('input, select, textarea')).find(inp => {
                            const t = (inp.getAttribute('type') || 'text').toLowerCase();
                            if (['hidden','submit','button','reset'].includes(t)) return false;
                            const id = inp.getAttribute('id');
                            const hasLbl = (id && document.querySelector(`label[for="${id}"]`)) || inp.getAttribute('aria-label') || inp.closest('label');
                            return !hasLbl;
                        });
                        if (unlab) boxes.unlabeled_input = boxOf(unlab);
                        const frm = document.querySelector('form');
                        if (frm) boxes.form = boxOf(frm);
                        const hd = document.querySelector('h1, h2, h3');
                        if (hd) boxes.heading = boxOf(hd);
                        const bodyEl = document.querySelector('main, section, div') || document.body;
                        if (bodyEl) boxes.main_area = boxOf(bodyEl);
                        return boxes;
                    })(),
                };
            }"""
        )

        await browser.close()

    # Compute exact contrast & Fitts's Law stats on live rendered targets
    rendered_elements = []
    live_low_contrast = []
    live_small_targets = []
    live_small_fonts = []

    for t in live_metrics.get("targets", []):
        fg = _parse_css_rgb(t["color"]) or (15, 23, 42)
        bg = _parse_css_rgb(t["bg_color"]) or (255, 255, 255)
        cr = contrast_ratio(fg, bg)
        item = {
            "kind": f"live_{t['tag']}",
            "tag": t["tag"],
            "text": t["text"],
            "bbox": t["bbox"],
            "fg_hex": rgb_to_hex(fg),
            "bg_hex": rgb_to_hex(bg),
            "contrast_ratio": cr,
            "font_size": round(t["font_size"], 1),
            "is_interactive": t["is_interactive"],
        }
        rendered_elements.append(item)

        if t["text"] and cr < 4.5 and not (t["font_size"] >= 18 and cr >= 3.0):
            live_low_contrast.append(item)
        if t["is_interactive"] and (t["bbox"]["h"] < 40 or t["bbox"]["w"] < 40):
            # Ignore tiny inline text links inside paragraphs unless they are buttons/inputs
            if t["tag"] in ("button", "input", "select", "textarea") or t["bbox"]["h"] < 28:
                live_small_targets.append(item)
        if t["text"] and t["font_size"] < 12.0:
            live_small_fonts.append(item)

    return {
        "html": html,
        "final_url": final_url,
        "load_ms": load_ms,
        "horizontal_overflow": live_metrics.get("horizontal_overflow", False),
        "dom_node_count": live_metrics.get("dom_node_count", 0),
        "rendered_elements": rendered_elements,
        "live_low_contrast": live_low_contrast,
        "live_small_targets": live_small_targets,
        "live_small_fonts": live_small_fonts,
        "special_boxes": live_metrics.get("special_boxes", {}),
    }


async def fetch_url_html(url: str) -> str:
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) UIUX-Evaluator-FYP/1.0"
    }
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        resp = await client.get(url, headers=headers)
        resp.raise_for_status()
        return resp.text


def analyze_html_dom(html: str, live_capture: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Stage 2 Structural Analysis: Parse HTML/DOM to extract accessibility,
    heading order, form label, landmark, error-handling, and live-rendered metrics.
    """
    soup = BeautifulSoup(html, "html.parser")

    title_tag = soup.find("title")
    page_title = title_tag.get_text(strip=True) if title_tag else ""

    imgs = soup.find_all("img")
    missing_alt = []
    for idx, img in enumerate(imgs):
        alt = img.get("alt")
        if alt is None or (isinstance(alt, str) and alt.strip() == "" and img.get("role") != "presentation"):
            src = img.get("src", f"image-{idx+1}")
            missing_alt.append(str(src)[:60])

    headings = []
    for level in range(1, 7):
        for h in soup.find_all(f"h{level}"):
            headings.append({"level": level, "text": h.get_text(strip=True)[:60]})

    h1_count = sum(1 for h in headings if h["level"] == 1)
    skipped_headings = []
    flow_headings = [int(tag.name[1]) for tag in soup.find_all(re.compile(r"^h[1-6]$"))]
    for i in range(1, len(flow_headings)):
        if flow_headings[i] - flow_headings[i - 1] > 1:
            skipped_headings.append(f"h{flow_headings[i-1]} -> h{flow_headings[i]}")

    labels_for = {lbl.get("for") for lbl in soup.find_all("label") if lbl.get("for")}
    inputs = soup.find_all(["input", "select", "textarea"])
    unlabeled_inputs = []
    for inp in inputs:
        itype = (inp.get("type") or "text").lower()
        if itype in ("hidden", "submit", "button", "reset"):
            continue
        inp_id = inp.get("id")
        has_label = (
            (inp_id and inp_id in labels_for)
            or bool(inp.get("aria-label"))
            or bool(inp.get("aria-labelledby"))
            or inp.find_parent("label") is not None
        )
        if not has_label:
            unlabeled_inputs.append(inp.get("name") or inp.get("placeholder") or itype)

    forms = soup.find_all("form")
    forms_without_error_region = 0
    for f in forms:
        has_error_el = bool(
            f.find(attrs={"role": "alert"})
            or f.find(attrs={"aria-live": True})
            or f.find(class_=re.compile(r"(error|invalid|feedback|alert|helper)", re.I))
        )
        if not has_error_el:
            forms_without_error_region += 1

    buttons = soup.find_all(["button", "a"])
    empty_interactive = 0
    generic_links = 0
    for el in buttons:
        txt = el.get_text(strip=True)
        aria = el.get("aria-label") or el.get("title") or ""
        if not txt and not aria and not el.find("img", alt=True):
            empty_interactive += 1
        elif txt.lower() in ("click here", "here", "read more", "more", "link"):
            generic_links += 1

    viewport_meta = soup.find("meta", attrs={"name": re.compile(r"^viewport$", re.I)})
    has_viewport = viewport_meta is not None

    has_main = soup.find("main") is not None or soup.find(attrs={"role": "main"}) is not None
    has_nav = soup.find("nav") is not None or soup.find(attrs={"role": "navigation"}) is not None

    summary = {
        "page_title": page_title,
        "total_images": len(imgs),
        "missing_alt_count": len(missing_alt),
        "missing_alt_samples": missing_alt[:5],
        "heading_count": len(headings),
        "h1_count": h1_count,
        "skipped_headings": skipped_headings,
        "total_inputs": len(inputs),
        "unlabeled_inputs_count": len(unlabeled_inputs),
        "unlabeled_inputs": unlabeled_inputs[:5],
        "form_count": len(forms),
        "forms_without_error_region": forms_without_error_region,
        "empty_interactive_count": empty_interactive,
        "generic_links_count": generic_links,
        "has_viewport_meta": has_viewport,
        "has_main_landmark": has_main,
        "has_nav_landmark": has_nav,
    }

    if live_capture:
        summary["final_url"] = live_capture.get("final_url")
        summary["load_ms"] = live_capture.get("load_ms")
        summary["dom_node_count"] = live_capture.get("dom_node_count")
        summary["horizontal_overflow"] = live_capture.get("horizontal_overflow", False)
        summary["live_low_contrast"] = live_capture.get("live_low_contrast", [])
        summary["live_small_targets"] = live_capture.get("live_small_targets", [])
        summary["live_small_fonts"] = live_capture.get("live_small_fonts", [])
        summary["special_boxes"] = live_capture.get("special_boxes", {})

    return summary


def render_dom_wireframe(dom_summary: Dict[str, Any], html: str, out_path: str, viewport: str = "desktop") -> str:
    w = 390 if viewport == "mobile" else 960
    h = 700 if viewport == "mobile" else 620
    img = Image.new("RGB", (w, h), (248, 250, 252))
    draw = ImageDraw.Draw(img)

    try:
        font_lg = ImageFont.truetype("arial.ttf", 18)
        font_md = ImageFont.truetype("arial.ttf", 13)
        font_sm = ImageFont.truetype("arial.ttf", 11)
    except Exception:
        font_lg = ImageFont.load_default()
        font_md = ImageFont.load_default()
        font_sm = ImageFont.load_default()

    draw.rectangle([0, 0, w, 56], fill=(255, 255, 255), outline=(226, 232, 240))
    title = dom_summary.get("page_title") or "Web Page Structural Preview"
    draw.text((24, 18), title[:42], fill=(15, 23, 42), font=font_lg)

    soup = BeautifulSoup(html, "html.parser")
    y = 84
    pad = 24
    cw = w - 2 * pad

    for tag in soup.find_all(["h1", "h2", "h3", "p", "form", "input", "button", "img"])[:14]:
        if y > h - 60:
            break
        name = tag.name
        txt = tag.get_text(strip=True)[:50]
        if name in ("h1", "h2", "h3"):
            draw.text((pad, y), f"[{name.upper()}] {txt or 'Heading'}", fill=(30, 41, 59), font=font_lg if name == "h1" else font_md)
            y += 34
        elif name == "p" and txt:
            draw.text((pad, y), txt, fill=(100, 116, 139), font=font_sm)
            y += 24
        elif name == "input":
            ph = tag.get("placeholder") or tag.get("name") or tag.get("type") or "input"
            draw.rounded_rectangle([pad, y, pad + min(cw, 340), y + 36], radius=4, fill=(255, 255, 255), outline=(203, 213, 225))
            draw.text((pad + 10, y + 10), str(ph), fill=(148, 163, 184), font=font_sm)
            y += 46
        elif name == "button":
            draw.rounded_rectangle([pad, y, pad + 160, y + 34], radius=4, fill=(37, 99, 235))
            draw.text((pad + 14, y + 9), txt or "Submit", fill=(255, 255, 255), font=font_sm)
            y += 46
        elif name == "img":
            alt = tag.get("alt")
            draw.rectangle([pad, y, pad + min(cw, 260), y + 64], fill=(226, 232, 240), outline=(148, 163, 184))
            draw.text((pad + 10, y + 24), f"IMG alt={alt!r}", fill=(71, 85, 105), font=font_sm)
            y += 76

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, format="PNG")
    return out_path
