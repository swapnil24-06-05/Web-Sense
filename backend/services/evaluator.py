import json
from typing import Dict, List, Any, Optional
import httpx


SEVERITY_MAP = {
    4: "Critical",
    3: "High",
    2: "Medium",
    1: "Low",
    0: "Info",
}


def _make_issue(
    title: str,
    description: str,
    category: str,
    severity_level: int,
    source_engine: str,
    rule_reference: str,
    evidence: str,
    suggested_fix: str,
    code_snippet: str = "",
    bbox: Optional[Dict[str, int]] = None,
) -> Dict[str, Any]:
    b = bbox or {"x": 0, "y": 0, "w": 0, "h": 0}
    return {
        "title": title,
        "description": description,
        "category": category,
        "severity_level": severity_level,
        "severity_label": SEVERITY_MAP.get(severity_level, "Medium"),
        "source_engine": source_engine,
        "rule_reference": rule_reference,
        "evidence": evidence,
        "suggested_fix": suggested_fix,
        "code_snippet": code_snippet,
        "bbox_x": int(b.get("x", 0)),
        "bbox_y": int(b.get("y", 0)),
        "bbox_w": int(b.get("w", 0)),
        "bbox_h": int(b.get("h", 0)),
    }


def run_rule_engine(
    visual: Optional[Dict[str, Any]],
    dom: Optional[Dict[str, Any]],
    viewport: str = "desktop",
    is_demo: bool = False,
) -> List[Dict[str, Any]]:
    """
    Objective, deterministic rule-based checks:
    WCAG 2.1, Fitts's Law, Gestalt Alignment, and DOM Accessibility.
    """
    issues: List[Dict[str, Any]] = []

    if is_demo:
        # Exact worked example from Section 6 of the FYP Study Guide
        issues.append(
            _make_issue(
                title="Subtitle and label text is too light to read comfortably",
                description="The light-grey text blends into the white card, making it hard for users to read—especially on phones or in bright rooms.",
                category="Accessibility",
                severity_level=3,
                source_engine="Rule Engine",
                rule_reference="WCAG 2.1 SC 1.4.3 (Contrast Minimum 4.5:1)",
                evidence="Measured contrast is 2.8:1 (#9AA5B1 on #FFFFFF), below the 4.5:1 minimum.",
                suggested_fix="Darken the text colour from #9AA5B1 to #475569 so it stands out clearly against white.",
                code_snippet="label, .form-subtitle {\n  color: #475569; /* 7.1:1 contrast on #FFFFFF */\n}",
                bbox={"x": 310, "y": 162, "w": 320, "h": 26},
            )
        )
        issues.append(
            _make_issue(
                title="The 'Login' button is too short (30 px) for easy tapping",
                description="On mobile phones, buttons shorter than 44 px are easy to miss. Making it taller gives users a confident, easy tap target.",
                category="Usability Heuristics",
                severity_level=2,
                source_engine="Rule Engine",
                rule_reference="Fitts's Law & WCAG 2.5.5 Target Size",
                evidence="Measured button height is 30 px (recommended is at least 44 px).",
                suggested_fix="Increase the button height from 30 px to at least 44 px.",
                code_snippet=".btn-login {\n  min-height: 44px;\n  padding: 10px 20px;\n  font-size: 15px;\n}",
                bbox={"x": 315, "y": 386, "w": 330, "h": 30},
            )
        )
        issues.append(
            _make_issue(
                title="No place on the form to show helpful error messages",
                description="If a user types a wrong email or password, there is no clear spot on the form to tell them what went wrong and how to fix it.",
                category="Usability Heuristics",
                severity_level=2,
                source_engine="Rule Engine",
                rule_reference="Nielsen #5 Error Prevention & #9 Error Recovery",
                evidence="No inline validation message area found near the form fields.",
                suggested_fix="Add a clear inline error message box right below the email/password fields.",
                code_snippet="<div role=\"alert\" aria-live=\"polite\" class=\"field-error\">\n  Please enter a valid email address.\n</div>",
                bbox={"x": 315, "y": 272, "w": 330, "h": 20},
            )
        )
        return issues

    if visual:
        low_c = visual.get("low_contrast_elements", [])
        for idx, el in enumerate(low_c[:4]):
            cr = el["contrast_ratio"]
            sev = 3 if cr < 3.0 else 2
            friendly_kind = {
                "button_or_input": "button or input box",
                "text_or_heading": "text or heading",
                "header_nav": "top navigation bar",
                "container_or_card": "card or section",
            }.get(el["kind"], "section")
            issues.append(
                _make_issue(
                    title=f"Text or element is too faint to read easily on this {friendly_kind}",
                    description=f"The foreground colour ({el['fg_hex']}) blends too closely into the background ({el['bg_hex']}), making it hard for users to read quickly—especially on mobile screens or in bright light.",
                    category="Accessibility",
                    severity_level=sev,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 1.4.3 Contrast (Minimum 4.5:1)",
                    evidence=f"Measured contrast is {cr}:1 (recommended is at least 4.5:1).",
                    suggested_fix=f"Make the text darker (or background lighter) so it stands out clearly at 4.5:1 or higher.",
                    code_snippet="/* Recommended accessible foreground */\ncolor: #1E293B; /* High contrast on light surfaces */",
                    bbox=el["bbox"],
                )
            )

        small_t = visual.get("small_targets", [])
        for el in small_t[:3]:
            bh = el["bbox"]["h"]
            issues.append(
                _make_issue(
                    title=f"Button or clickable box is too small to tap comfortably ({bh} px tall)",
                    description="Users on phones or trackpads can easily miss or mis-tap small buttons. Making clickable areas at least 44 px tall makes the page feel effortless to use.",
                    category="Usability Heuristics",
                    severity_level=2,
                    source_engine="Rule Engine",
                    rule_reference="Fitts's Law & WCAG 2.5.5 Target Size (>= 44 px)",
                    evidence=f"Measured clickable area is {el['bbox']['w']}x{bh} px (recommended height >= 44 px).",
                    suggested_fix=f"Increase the button height from {bh} px to at least 44 px by adding vertical padding.",
                    code_snippet="button, input[type='submit'] {\n  min-height: 44px;\n  padding: 10px 16px;\n}",
                    bbox=el["bbox"],
                )
            )

        density = visual.get("visual_density", 0.25)
        fallback_box = (
            visual["elements"][0]["bbox"]
            if visual.get("elements")
            else {"x": 24, "y": 24, "w": max(120, int(visual.get("width", 800) * 0.6)), "h": max(80, int(visual.get("height", 600) * 0.35))}
        )
        if density > 0.58:
            issues.append(
                _make_issue(
                    title="Page looks crowded with too little breathing room",
                    description="Too many elements are packed closely together, which can overwhelm first-time visitors and hide the main action you want them to take.",
                    category="Layout & Hierarchy",
                    severity_level=2,
                    source_engine="Visual Analyzer",
                    rule_reference="Gestalt Figure-Ground & Nielsen #8 Minimalist Design",
                    evidence=f"Active content fills {int(density * 100)}% of the screen (recommended <= 45% for clean scannability).",
                    suggested_fix="Add more spacing (24–32 px) between sections and extra padding inside cards.",
                    code_snippet=".section-container {\n  padding: 24px;\n  gap: 20px;\n}",
                    bbox=fallback_box,
                )
            )

        align_var = visual.get("alignment_variance", 0.0)
        if align_var > 65.0:
            issues.append(
                _make_issue(
                    title="Sections and cards are not lined up neatly on the left",
                    description="When headings, cards, or inputs start at slightly different horizontal positions, the layout looks unpolished and harder to scan.",
                    category="Consistency",
                    severity_level=1,
                    source_engine="Visual Analyzer",
                    rule_reference="Gestalt Principle of Alignment & Continuity",
                    evidence=f"Elements vary by {align_var} px from a clean left grid line.",
                    suggested_fix="Align all main headings, forms, and cards to the same left margin or CSS grid.",
                    code_snippet=".layout-grid {\n  max-width: 1120px;\n  margin: 0 auto;\n  padding-inline: 24px;\n}",
                    bbox=visual["elements"][min(1, len(visual["elements"]) - 1)]["bbox"] if visual.get("elements") else fallback_box,
                )
            )

    if dom:
        sboxes = dom.get("special_boxes", {})
        if dom.get("missing_alt_count", 0) > 0:
            issues.append(
                _make_issue(
                    title=f"{dom['missing_alt_count']} image(s) missing descriptive alt text",
                    description="Screen readers cannot describe images that lack an alt attribute, blocking visually impaired users.",
                    category="Accessibility",
                    severity_level=3,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 1.1.1 Non-text Content",
                    evidence=f"Found {dom['missing_alt_count']} <img> tags without alt text (e.g., {', '.join(dom.get('missing_alt_samples', [])[:2])}).",
                    suggested_fix="Add concise, meaningful alt attributes to informative images or alt='' for decorative icons.",
                    code_snippet='<img src="banner.png" alt="Product dashboard preview" />',
                    bbox=sboxes.get("missing_alt") or sboxes.get("main_area"),
                )
            )

        if dom.get("h1_count", 0) == 0 or dom.get("skipped_headings"):
            issues.append(
                _make_issue(
                    title="Broken heading hierarchy in DOM structure",
                    description="Missing <h1> or skipped heading levels (e.g. h1 to h3) confuse screen-reader navigation and weaken visual hierarchy.",
                    category="Readability",
                    severity_level=2,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 1.3.1 Info & Relationships",
                    evidence=f"h1 count: {dom.get('h1_count', 0)}; skipped levels: {dom.get('skipped_headings') or 'none'}.",
                    suggested_fix="Ensure exactly one <h1> per page and nest <h2>, <h3> sequentially without skipping levels.",
                    code_snippet="<h1>Main Page Title</h1>\n<h2>Section Heading</h2>",
                    bbox=sboxes.get("heading") or sboxes.get("main_area"),
                )
            )

        if dom.get("unlabeled_inputs_count", 0) > 0:
            issues.append(
                _make_issue(
                    title=f"{dom['unlabeled_inputs_count']} form input(s) lack associated labels",
                    description="Placeholder text disappears when typing and is not reliably announced by assistive technologies.",
                    category="Accessibility",
                    severity_level=3,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 3.3.2 Labels or Instructions",
                    evidence=f"Unlabeled inputs: {', '.join(dom.get('unlabeled_inputs', []))}.",
                    suggested_fix="Associate a visible <label for='id'> or aria-label with every form input.",
                    code_snippet='<label for="email">Email Address</label>\n<input id="email" type="email" />',
                    bbox=sboxes.get("unlabeled_input") or sboxes.get("form"),
                )
            )

        if dom.get("forms_without_error_region", 0) > 0:
            issues.append(
                _make_issue(
                    title="Form lacks accessible error-message container",
                    description="Without an inline validation region, users cannot easily diagnose and recover from input errors.",
                    category="Usability Heuristics",
                    severity_level=2,
                    source_engine="Rule Engine",
                    rule_reference="Nielsen #5 Error Prevention & #9 Error Recovery",
                    evidence=f"{dom['forms_without_error_region']} <form> element(s) have no role='alert' or aria-live feedback node.",
                    suggested_fix="Add inline validation feedback with aria-live='polite' next to form controls.",
                    code_snippet='<span role="alert" class="error-msg">Invalid input</span>',
                    bbox=sboxes.get("form") or sboxes.get("unlabeled_input"),
                )
            )

        if viewport == "mobile" and not dom.get("has_viewport_meta", True):
            issues.append(
                _make_issue(
                    title="Missing responsive viewport meta tag",
                    description="Mobile browsers will render the desktop layout zoomed out, making text unreadable and buttons tiny.",
                    category="Layout & Hierarchy",
                    severity_level=4,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 1.4.10 Reflow (Mobile)",
                    evidence="No <meta name='viewport' content='width=device-width, initial-scale=1'> found in <head>.",
                    suggested_fix="Add the standard responsive viewport meta tag inside <head>.",
                    code_snippet='<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
                    bbox=sboxes.get("main_area"),
                )
            )

        if not dom.get("has_main_landmark", True):
            issues.append(
                _make_issue(
                    title="Missing <main> semantic landmark",
                    description="Semantic landmarks let keyboard and screen-reader users skip repetitive navigation.",
                    category="Accessibility",
                    severity_level=1,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 2.4.1 Bypass Blocks",
                    evidence="No <main> tag or role='main' found in document.",
                    suggested_fix="Wrap the primary page content in a <main> element.",
                    code_snippet="<main>\n  <!-- Primary page content -->\n</main>",
                    bbox=sboxes.get("main_area"),
                )
            )

        if dom.get("horizontal_overflow"):
            issues.append(
                _make_issue(
                    title="Horizontal page overflow detected on viewport",
                    description="Content extends wider than the viewport, forcing horizontal scrolling and breaking mobile usability.",
                    category="Layout & Hierarchy",
                    severity_level=3,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 1.4.10 Reflow",
                    evidence="document.documentElement.scrollWidth exceeds viewport innerWidth.",
                    suggested_fix="Set max-width: 100% and box-sizing: border-box on wide containers/images.",
                    code_snippet="*, *::before, *::after {\n  box-sizing: border-box;\n}\nimg, section {\n  max-width: 100%;\n}",
                )
            )

        for lc in dom.get("live_low_contrast", [])[:4]:
            cr = lc["contrast_ratio"]
            sev = 3 if cr < 3.0 else 2
            label_txt = lc.get("text") or lc.get("tag", "element")
            issues.append(
                _make_issue(
                    title=f"Low rendered contrast ({cr}:1) on <{lc['tag']}> \"{label_txt[:28]}\"",
                    description="Computed foreground text colour does not meet WCAG 4.5:1 contrast against its effective rendered background.",
                    category="Accessibility",
                    severity_level=sev,
                    source_engine="Rule Engine",
                    rule_reference="WCAG 2.1 SC 1.4.3 Contrast (Minimum 4.5:1)",
                    evidence=f"Computed {lc['fg_hex']} on {lc['bg_hex']} (ratio {cr}:1, font-size {lc['font_size']} px).",
                    suggested_fix=f"Darken text colour {lc['fg_hex']} or increase background contrast on {lc['bg_hex']} to >= 4.5:1.",
                    code_snippet=f"/* Fix contrast for <{lc['tag']}> */\ncolor: #0F172A;\nbackground-color: {lc['bg_hex']};",
                    bbox=lc["bbox"],
                )
            )

        for st in dom.get("live_small_targets", [])[:3]:
            bh = st["bbox"]["h"]
            bw = st["bbox"]["w"]
            label_txt = st.get("text") or st.get("tag", "control")
            issues.append(
                _make_issue(
                    title=f"Undersized interactive target ({bw}x{bh} px) on <{st['tag']}> \"{label_txt[:24]}\"",
                    description="Interactive controls smaller than 44x44 px increase miss-clicks and violate Fitts's Law touch ergonomics.",
                    category="Usability Heuristics",
                    severity_level=2,
                    source_engine="Rule Engine",
                    rule_reference="Fitts's Law & WCAG 2.5.5 Target Size (>= 44 px)",
                    evidence=f"Rendered bounding box is {bw}x{bh} px at ({st['bbox']['x']}, {st['bbox']['y']}).",
                    suggested_fix=f"Increase height/padding of <{st['tag']}> from {bh} px to at least 44 px.",
                    code_snippet=f"{st['tag']} {{\n  min-height: 44px;\n  min-width: 44px;\n  padding: 10px 16px;\n}}",
                    bbox=st["bbox"],
                )
            )

        if dom.get("live_small_fonts"):
            sf = dom["live_small_fonts"][0]
            issues.append(
                _make_issue(
                    title=f"Small body/label font size ({sf['font_size']} px) reduces readability",
                    description="Text rendered below 12 px strains reading, especially on mobile and high-DPI displays.",
                    category="Readability",
                    severity_level=1,
                    source_engine="Rule Engine",
                    rule_reference="Typography Readability (>= 14-16 px body, >= 12 px captions)",
                    evidence=f"Found {len(dom['live_small_fonts'])} element(s) rendered below 12 px (e.g. \"{sf.get('text', '')[:30]}\" at {sf['font_size']} px).",
                    suggested_fix="Increase base font-size to 14–16 px and minimum caption size to 12 px.",
                    code_snippet="body {\n  font-size: 16px;\n  line-height: 1.5;\n}",
                    bbox=sf["bbox"],
                )
            )

    return issues


async def run_ai_reasoning(
    visual: Optional[Dict[str, Any]],
    dom: Optional[Dict[str, Any]],
    rule_issues: List[Dict[str, Any]],
    vlm_provider: str = "builtin",
    vlm_api_key: str = "",
    is_demo: bool = False,
) -> Dict[str, Any]:
    """
    Subjective UX assessment & plain-language improvement synthesis.
    Grounded with extracted visual/DOM facts to prevent hallucination (Panel Q6).
    """
    ai_issues: List[Dict[str, Any]] = []
    summary = ""

    # Optional live Gemini / OpenAI API call if user configured a key
    if vlm_provider == "openai" and vlm_api_key.strip():
        try:
            facts = {
                "element_count": visual.get("element_count") if visual else 0,
                "visual_density": visual.get("visual_density") if visual else None,
                "rule_issues": [i["title"] for i in rule_issues],
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {vlm_api_key.strip()}"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {
                                "role": "system",
                                "content": "You are a senior UX evaluator. Given grounded UI analysis facts, return a concise 2-sentence subjective UX critique.",
                            },
                            {"role": "user", "content": json.dumps(facts)},
                        ],
                        "max_tokens": 180,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    summary = data["choices"][0]["message"]["content"].strip()
        except Exception:
            summary = ""

    # Grounded subjective UX heuristics (always reliable, zero hallucination)
    if is_demo:
        ai_issues.append(
            _make_issue(
                title="Weak visual hierarchy between secondary helper text and primary CTA",
                description="The muted subtitle and secondary 'Forgot password' link share nearly identical visual weight with the form labels, making the scanning path flat.",
                category="Layout & Hierarchy",
                severity_level=1,
                source_engine="AI Reasoning",
                rule_reference="Nielsen #8 Aesthetic & Minimalist Design",
                evidence="Title (24 px) vs. subtitle/labels (12 px, low contrast) leaves a sharp jump without clear intermediate grouping.",
                suggested_fix="Group the email/password fields with consistent 14 px #334155 labels and differentiate the helper link with subtle underline on hover.",
                code_snippet=".form-label {\n  font-size: 14px;\n  font-weight: 500;\n  color: #334155;\n}",
                bbox={"x": 315, "y": 210, "w": 220, "h": 18},
            )
        )
        summary = (
            "The login screen is clean and focused, but suffers from two high-impact usability barriers: "
            "low-contrast helper/label text (2.8:1) and an undersized 30 px Login button. "
            "Fixing the contrast first and expanding the primary button to 44 px with inline validation will immediately raise accessibility and mobile usability."
        )
        return {"issues": ai_issues, "summary": summary}

    el_count = visual.get("element_count", 0) if visual else 0
    ai_bbox = (
        visual["elements"][0]["bbox"]
        if visual and visual.get("elements")
        else (dom.get("special_boxes", {}).get("main_area") if dom else None)
    )
    if el_count > 16:
        ai_issues.append(
            _make_issue(
                title="Elevated cognitive load from competing visual blocks",
                description="Having many simultaneous blocks of similar visual weight forces users to scan longer before locating the primary call to action.",
                category="Readability",
                severity_level=2,
                source_engine="AI Reasoning",
                rule_reference="Hick's Law & Nielsen #8 Aesthetic Design",
                evidence=f"Detected {el_count} distinct visual regions in a single viewport.",
                suggested_fix="Consolidate secondary cards or use progressive disclosure (tabs/accordions) to highlight 1 primary action.",
                bbox=ai_bbox,
            )
        )
    elif el_count > 0:
        ai_issues.append(
            _make_issue(
                title="Clarify primary call-to-action visual dominance",
                description="Ensure the most important user action stands out clearly via size, contrast, and surrounding whitespace so first-time users know where to click.",
                category="Layout & Hierarchy",
                severity_level=1,
                source_engine="AI Reasoning",
                rule_reference="Visual Hierarchy & Nielsen #6 Recognition Rather Than Recall",
                evidence=f"Analyzed {el_count} UI regions; primary action prominence can be reinforced.",
                suggested_fix="Use a distinct solid fill for the single primary CTA and keep secondary actions outlined or text-only.",
                bbox=ai_bbox,
            )
        )

    if not summary:
        high_n = sum(1 for i in rule_issues if i["severity_level"] >= 3)
        med_n = sum(1 for i in rule_issues if i["severity_level"] == 2)
        if high_n > 0:
            summary = (
                f"Evaluation identified {high_n} high-severity and {med_n} medium-severity issues. "
                "Prioritize resolving accessibility contrast/labeling barriers first, then refine target sizes and layout spacing."
            )
        elif med_n > 0:
            summary = (
                f"Overall structure is solid with {med_n} medium-severity usability improvements recommended "
                "around interactive target sizing, spacing, and error prevention."
            )
        else:
            summary = (
                "The interface demonstrates strong baseline accessibility and structural clarity. "
                "Minor refinements to visual hierarchy and alignment will further polish the user experience."
            )

    return {"issues": ai_issues, "summary": summary}


def compute_scores(
    issues: List[Dict[str, Any]],
    weights: Optional[Dict[str, float]] = None,
) -> Dict[str, Any]:
    """
    Compute category scores (0-100) from issue severities (Nielsen 0..4)
    and combine them using configurable weights (Panel Q7).
    """
    w = weights or {
        "Accessibility": 0.25,
        "Readability": 0.20,
        "Layout & Hierarchy": 0.20,
        "Consistency": 0.15,
        "Usability Heuristics": 0.20,
    }

    penalty_map = {4: 28, 3: 18, 2: 10, 1: 4, 0: 0}
    cat_scores = {
        "Accessibility": 100.0,
        "Readability": 100.0,
        "Layout & Hierarchy": 100.0,
        "Consistency": 100.0,
        "Usability Heuristics": 100.0,
    }

    for iss in issues:
        cat = iss["category"]
        if cat in cat_scores:
            cat_scores[cat] = max(15.0, cat_scores[cat] - penalty_map.get(iss["severity_level"], 8))

    total_w = sum(w.values()) or 1.0
    overall = sum(cat_scores[c] * (w.get(c, 0.2) / total_w) for c in cat_scores)

    return {
        "overall": round(overall, 1),
        "Accessibility": round(cat_scores["Accessibility"], 1),
        "Readability": round(cat_scores["Readability"], 1),
        "Layout & Hierarchy": round(cat_scores["Layout & Hierarchy"], 1),
        "Consistency": round(cat_scores["Consistency"], 1),
        "Usability Heuristics": round(cat_scores["Usability Heuristics"], 1),
    }


async def evaluate_ui(
    visual: Optional[Dict[str, Any]],
    dom: Optional[Dict[str, Any]],
    mode: str = "hybrid",
    viewport: str = "desktop",
    weights: Optional[Dict[str, float]] = None,
    vlm_provider: str = "builtin",
    vlm_api_key: str = "",
    is_demo: bool = False,
) -> Dict[str, Any]:
    """
    Full Stage 3 & Stage 4 pipeline with Ablation Study metrics (Rules-Only vs AI-Only vs Hybrid).
    """
    rule_issues = run_rule_engine(visual, dom, viewport=viewport, is_demo=is_demo)
    ai_res = await run_ai_reasoning(
        visual, dom, rule_issues, vlm_provider=vlm_provider, vlm_api_key=vlm_api_key, is_demo=is_demo
    )
    ai_issues = ai_res["issues"]

    if mode == "rules_only":
        active_issues = rule_issues
    elif mode == "ai_only":
        active_issues = ai_issues
    else:
        active_issues = rule_issues + ai_issues

    # Sort by Nielsen severity descending
    active_issues.sort(key=lambda x: x["severity_level"], reverse=True)

    scores = compute_scores(active_issues, weights=weights)
    rules_scores = compute_scores(rule_issues, weights=weights)
    ai_scores = compute_scores(ai_issues, weights=weights)
    hybrid_scores = compute_scores(rule_issues + ai_issues, weights=weights)

    ablation = {
        "rules_only": {"issue_count": len(rule_issues), "overall_score": rules_scores["overall"]},
        "ai_only": {"issue_count": len(ai_issues), "overall_score": ai_scores["overall"]},
        "hybrid": {"issue_count": len(rule_issues) + len(ai_issues), "overall_score": hybrid_scores["overall"]},
        "baseline_lighthouse_est": {
            "issue_count": sum(1 for i in rule_issues if i["category"] == "Accessibility"),
            "note": "Technical accessibility checks only (misses visual hierarchy, Fitts's Law & UX heuristics).",
        },
    }

    return {
        "issues": active_issues,
        "scores": scores,
        "ai_summary": ai_res["summary"],
        "ablation": ablation,
    }
