"""Generate NexusRef capability overview deck (run: python scripts/generate-nexusref-overview-pptx.py)."""

from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt


def add_title_slide(prs: Presentation, title: str, subtitle: str) -> None:
    layout = prs.slide_layouts[0]
    slide = prs.slides.add_slide(layout)
    slide.shapes.title.text = title
    sub = slide.placeholders[1]
    sub.text = subtitle


def add_bullet_slide(prs: Presentation, title: str, bullets: list[str]) -> None:
    layout = prs.slide_layouts[1]
    slide = prs.slides.add_slide(layout)
    slide.shapes.title.text = title
    body = slide.placeholders[1]
    tf = body.text_frame
    tf.clear()

    for i, line in enumerate(bullets):
        if i == 0:
            p = tf.paragraphs[0]
        else:
            p = tf.add_paragraph()
        p.text = line
        p.level = 0
        p.font.size = Pt(20)


def main() -> None:
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    accent = RGBColor(0x1A, 0x56, 0x5C)

    add_title_slide(
        prs,
        "NexusRef",
        "What this app can do\nCommunication & document management for project teams",
    )

    add_bullet_slide(
        prs,
        "The idea in one sentence",
        [
            "One secure workspace for business correspondence and files—",
            "organized by business (tenant), project, and department folder.",
            "Replaces scattered email threads and drives with a single audit-ready repository.",
        ],
    )

    add_bullet_slide(
        prs,
        "Multi-tenant workspace",
        [
            "Multiple businesses (tenants) with isolated data boundaries",
            "Projects per tenant with status, codes, and activity context",
            "Department folders (contracts, quality, finance, etc.) with confidentiality levels",
            "Acting user switcher—see the workspace as a specific team member",
        ],
    )

    add_bullet_slide(
        prs,
        "Communications & inbox",
        [
            "Unified inbox: email-style threads plus letter, chat, and meeting kinds",
            "Create threads with subject, preview, participants, and priority",
            "AI-assisted drafting for formal communications (templates + context)",
            "Microsoft Outlook: import recent inbox messages via Microsoft Graph (Mail.Read)",
        ],
    )

    add_bullet_slide(
        prs,
        "Documents & workflows",
        [
            "Document vault: upload files, titles, types, versions, tags, and status",
            "Download stored files; update metadata in place",
            "Approval tasks linked to documents with roles, due dates, and risk flags",
            "Move tasks through drafting → review → approval-style states",
        ],
    )

    add_bullet_slide(
        prs,
        "References, search & audit",
        [
            "Automatic letter-style reference numbers (tenant + project + type + year + sequence)",
            "Search across communications, document titles, references, and metadata",
            "Immutable-style audit log: who did what, on which entity, with detail for review",
        ],
    )

    add_bullet_slide(
        prs,
        "Microsoft & sign-in",
        [
            "Microsoft Entra ID (Azure AD) sign-in foundation for enterprise identity",
            "Delegated permissions include Mail.Read for inbox import into NexusRef threads",
            "Session cookies for acting user; APIs enforce folder write rules",
        ],
    )

    add_bullet_slide(
        prs,
        "Security & deployment (current stack)",
        [
            "Next.js web app with security-oriented response headers",
            "PostgreSQL + Prisma for durable multi-tenant data (when DATABASE_URL is set)",
            "Local disk uploads for development; cloud blob storage is a natural next step",
            "Health endpoint and CI typecheck/build for quality gates",
        ],
    )

    add_bullet_slide(
        prs,
        "Roadmap direction (not all shipped yet)",
        [
            "Deeper Graph sync, real SMTP send, semantic / RAG search, pgvector",
            "E-signatures, OCR, mobile PWA, analytics, notification channels",
            "Use PROGRESS.md in the repo for a precise shipped vs. planned checklist",
        ],
    )

    add_bullet_slide(
        prs,
        "Who it is for",
        [
            "Legal, finance, consulting, manufacturing, and compliance-heavy teams",
            "Organizations that need traceable references and approval trails",
            "Anyone consolidating project communications with document context in one place",
        ],
    )

    # Subtle title color on first slide only is awkward in python-pptx without more code;
    # set title color on all title shapes for cohesion
    for slide in prs.slides:
        for shape in slide.shapes:
            if not shape.has_text_frame:
                continue
            if shape == slide.shapes.title:
                for p in shape.text_frame.paragraphs:
                    for r in p.runs:
                        r.font.color.rgb = accent
                        r.font.bold = True

    out = Path(__file__).resolve().parents[1] / "NexusRef-What-It-Can-Do.pptx"
    prs.save(out)
    print(f"Wrote {out}")


if __name__ == "__main__":
    main()
