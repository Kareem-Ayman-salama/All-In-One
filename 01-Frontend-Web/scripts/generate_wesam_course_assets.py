"""Generate polished Arabic study PDFs and short course motion videos.

The generated assets are original AIN course materials for the Wesam Arabic
grammar pilot. PDFs are written both to the repository artifact output folder
and to the public web directory used by the course experience.
"""

from __future__ import annotations

import math
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable, Sequence

import arabic_reshaper
import av
from bidi.algorithm import get_display
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.colors import Color, HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[2]
PUBLIC_DIR = ROOT / "01-Frontend-Web" / "public" / "resources" / "nahw"
PDF_OUTPUT_DIR = ROOT / "output" / "pdf"
TEMP_DIR = ROOT / "tmp" / "pdfs"

NAVY = "#0F2A43"
BLUE = "#2563EB"
TEAL = "#0F9F8F"
GOLD = "#D99A24"
IVORY = "#FBF7ED"
SLATE = "#52677B"
WHITE = "#FFFFFF"


@dataclass(frozen=True)
class VideoLesson:
    """Structured content for one short motion lesson."""

    slug: str
    title: str
    eyebrow: str
    slides: tuple[tuple[str, str], ...]


@dataclass(frozen=True)
class PdfSection:
    """One content section rendered as a PDF page."""

    title: str
    subtitle: str
    bullets: tuple[str, ...]
    example: str | None = None
    note: str | None = None


VIDEOS: tuple[VideoLesson, ...] = (
    VideoLesson(
        slug="01-why-grammar",
        title="لماذا نتعلم النحو؟",
        eyebrow="الوحدة الأولى - ملخص بصري",
        slides=(
            (
                "النحو يصنع المعنى",
                "الحركة ليست زينة؛ بل تساعدنا على فهم وظيفة الكلمة داخل الجملة.",
            ),
            ("ابدأ بالسؤال", "مَن قام بالفعل؟ ما الذي وقع عليه الفعل؟ وعَمَّ نتحدث؟"),
            ("مثال سريع", "قرأَ الطالبُ الكتابَ: الطالبُ فاعل، والكتابَ مفعول به."),
            ("مهمتك", "اقرأ جملة قصيرة وحدد الكلمة التي تغيّر معناها إذا تغيّرت حركتها."),
        ),
    ),
    VideoLesson(
        slug="02-word-types",
        title="أقسام الكلمة",
        eyebrow="الوحدة الثانية - ملخص بصري",
        slides=(
            ("اسم", "يدل على إنسان أو حيوان أو شيء أو معنى، ولا يقترن بزمن."),
            ("فعل", "يدل على حدث وزمن: كتبَ، يكتبُ، اكتبْ."),
            ("حرف", "يظهر معناه حين يرتبط بكلمات أخرى: في، إلى، من."),
            ("طبّق الآن", "صنّف كلمات الجملة: كتبَ الطالبُ في الدفترِ."),
        ),
    ),
    VideoLesson(
        slug="03-noun-verb-signs",
        title="علامات الاسم والفعل",
        eyebrow="الوحدة الثالثة - ملخص بصري",
        slides=(
            ("علامات الاسم", "يقبل أل، والتنوين، والجر، والنداء في سياقات مناسبة."),
            ("علامات الفعل", "قد يقبل تاء التأنيث أو السين وسوف أو ياء المخاطبة."),
            ("السياق أولًا", "لا نحفظ العلامة وحدها؛ نقرأ الجملة ونفهم المعنى."),
            ("تحدٍ سريع", "هل كلمة «العلم» اسم؟ اذكر علامتين تؤكدان إجابتك."),
        ),
    ),
    VideoLesson(
        slug="04-number-forms",
        title="المفرد والمثنى والجمع",
        eyebrow="الوحدة الرابعة - ملخص بصري",
        slides=(
            ("المفرد", "يدل على واحد أو واحدة: طالب، معلمة."),
            ("المثنى", "يدل على اثنين أو اثنتين: طالبان، معلمتان."),
            ("الجمع", "يدل على أكثر من اثنين: طلاب، معلمات، معلمون."),
            ("راقب العلامة", "تتغير علامة الإعراب باختلاف نوع الكلمة وعددها."),
        ),
    ),
)


STUDY_GUIDE: tuple[PdfSection, ...] = (
    PdfSection(
        "خريطة التأسيس",
        "أربع محطات تساعدك على بناء أساس نحوي ثابت.",
        (
            "افهم أثر الحركة في المعنى قبل حفظ المصطلحات.",
            "ميّز الاسم والفعل والحرف من العلامة والسياق.",
            "اربط العدد ببنية الكلمة وعلامة إعرابها.",
            "حلّل الجملة بسؤال المعنى ثم حدّد الوظيفة والعلامة.",
        ),
        note="طريقة المذاكرة: شاهد الملخص، اقرأ الصفحة، ثم أجب عن تدريب قصير دون الرجوع للقاعدة.",
    ),
    PdfSection(
        "أقسام الكلمة",
        "كل كلمة عربية تنتمي إلى اسم أو فعل أو حرف.",
        (
            "الاسم: معنى غير مقترن بزمن، مثل علم وكتاب وصدق.",
            "الفعل: حدث مرتبط بزمن، مثل كتب ويكتب واكتب.",
            "الحرف: يظهر معناه مع غيره، مثل في وإلى ومن.",
            "السياق هو الحكم النهائي إذا تشابه شكل الكلمة.",
        ),
        example="كتبَ الطالبُ في الدفترِ: كتبَ فعل، الطالبُ والدفترِ اسمان، وفي حرف.",
        note="فخ شائع: ليس كل ما يبدأ بأل اسمًا في كل سياق؛ افهم الجملة كاملة أولًا.",
    ),
    PdfSection(
        "علامات الاسم والفعل",
        "استخدم العلامات كأدلة تحقق، لا كقائمة للحفظ فقط.",
        (
            "من علامات الاسم: أل، التنوين، الجر، النداء.",
            "من علامات الفعل الماضي: تاء التأنيث الساكنة وتاء الفاعل.",
            "من علامات المضارع: السين وسوف ولم ولاء النهي.",
            "من علامات الأمر: الدلالة على الطلب وقبول ياء المخاطبة.",
        ),
        example="سيكتبُ الطالبُ: دخول السين يؤكد أن يكتب فعل مضارع.",
    ),
    PdfSection(
        "المفرد والمثنى والجمع",
        "يتغير شكل الكلمة وعلامتها بحسب العدد والنوع.",
        (
            "المفرد يدل على واحد أو واحدة.",
            "المثنى يرفع بالألف وينصب ويجر بالياء.",
            "جمع المذكر السالم يرفع بالواو وينصب ويجر بالياء.",
            "جمع المؤنث السالم يرفع بالضمة وينصب ويجر بالكسرة.",
        ),
        example="حضر المعلمانِ، وشاهدتُ المعلمينِ، وسلمتُ على المعلمينِ.",
        note="راقب موقع الكلمة قبل اختيار العلامة؛ الصيغة وحدها لا تكفي.",
    ),
    PdfSection(
        "الجملة الاسمية والفعلية",
        "افهم البناء العام قبل بدء الإعراب التفصيلي.",
        (
            "الجملة الاسمية تبدأ باسم غالبًا وتتكون من مبتدأ وخبر.",
            "الجملة الفعلية تبدأ بفعل غالبًا وتتكون من فعل وفاعل.",
            "قد يأتي المفعول به إذا كان الفعل متعديًا.",
            "الخبر قد يكون مفردًا أو جملة أو شبه جملة.",
        ),
        example="العلمُ نورٌ جملة اسمية، وقرأَ الطالبُ الكتابَ جملة فعلية.",
    ),
    PdfSection(
        "خريطة الإعراب الأربع",
        "اتبع الخطوات نفسها في كل مرة حتى يصبح التحليل عادة.",
        (
            "حدّد نوع الكلمة: اسم أم فعل أم حرف.",
            "حدّد موقعها ووظيفتها داخل الجملة.",
            "حدّد الحكم: رفع أو نصب أو جر أو جزم أو بناء.",
            "حدّد العلامة وسبب اختيارها.",
        ),
        example="الطالبُ في «قرأ الطالبُ»: اسم، فاعل، مرفوع، وعلامة رفعه الضمة.",
        note="لا تبدأ بالحركة الأخيرة؛ ابدأ بالمعنى والوظيفة.",
    ),
    PdfSection(
        "خطة مراجعة أسبوعية",
        "مراجعة قصيرة متكررة أفضل من جلسة حفظ طويلة.",
        (
            "اليوم الأول: شاهد الفيديو وسجل ثلاث ملاحظات.",
            "اليوم الثاني: حل عشر جمل تصنيف.",
            "اليوم الثالث: راجع أخطاءك واكتب سبب كل خطأ.",
            "اليوم الرابع: اختبر نفسك دون الرجوع للملخص.",
            "اليوم الخامس: اكتب فقرة قصيرة وطبّق القاعدة.",
        ),
        note="إذا كانت النتيجة أقل من 70%، راجع الدرس ثم أعد التدريب بأسئلة جديدة.",
    ),
)


WORKBOOK_SECTIONS: tuple[PdfSection, ...] = (
    PdfSection(
        "المستوى الأول - التصنيف",
        "أسئلة تأسيسية للتأكد من فهم الاسم والفعل والحرف.",
        (
            "1. صنّف: مدرسة، كتبَ، في، يقرأُ، الصدق، إلى.",
            "2. استخرج اسمًا وفعلًا وحرفًا من جملة: ذهبَ خالدٌ إلى المدرسةِ.",
            "3. ضع خطًا تحت الفعل الماضي: ينجح، نجح، انجح.",
            "4. اذكر علامتين تدلان على أن كلمة الطالب اسم.",
            "5. صح أم خطأ: الحرف يدل على معنى كامل مستقل.",
            "6. حوّل الفعل كتبَ إلى مضارع ثم أمر.",
        ),
        note="الدرجة المقترحة: نقطة لكل إجابة صحيحة، ونقطتان للسؤال التفسيري.",
    ),
    PdfSection(
        "المستوى الثاني - العلامات",
        "اربط العلامة بنوع الكلمة والسياق.",
        (
            "7. أدخل أل على: كتاب، مدرسة، علم.",
            "8. ضع تنوينًا مناسبًا على: قلم، باب، طريق.",
            "9. أدخل السين أو سوف على فعل مضارع من إنشائك.",
            "10. كوّن جملة تحتوي فعلًا يقبل تاء التأنيث الساكنة.",
            "11. علل: كلمة سيكتب فعل مضارع.",
            "12. صحح العبارة: كل كلمة تقبل التنوين هي فعل.",
        ),
    ),
    PdfSection(
        "المستوى الثالث - العدد",
        "طبّق على المفرد والمثنى والجمع وعلامات الإعراب.",
        (
            "13. حوّل طالب إلى مثنى وجمع مذكر سالم.",
            "14. حوّل معلمة إلى مثنى وجمع مؤنث سالم.",
            "15. أكمل: حضر ____، وشاهدتُ ____ (المعلمان).",
            "16. اختر الصواب: سلّمتُ على المعلمون أم المعلمين؟",
            "17. اكتب جملة يكون فيها المثنى مفعولًا به.",
            "18. فسّر علامة رفع كلمة المعلمون في جملة من إنشائك.",
        ),
    ),
    PdfSection(
        "المستوى الرابع - بناء الجملة",
        "انتقل من التعرف إلى التحليل.",
        (
            "19. حدد المبتدأ والخبر: الأمانةُ فضيلةٌ.",
            "20. حدد نوع الخبر: الكتابُ فوقَ الطاولةِ.",
            "21. حدد الفعل والفاعل: عادَ المسافرُ.",
            "22. حدد المفعول به: قرأَ الطالبُ الدرسَ.",
            "23. حوّل جملة اسمية من إنشائك إلى جملة فعلية.",
            "24. اكتب خبرًا جملة ثم خبرًا شبه جملة.",
        ),
    ),
    PdfSection(
        "المستوى الخامس - الإعراب",
        "استخدم خريطة النوع والموقع والحكم والعلامة.",
        (
            "25. أعرب الطالبُ في: حضرَ الطالبُ مبكرًا.",
            "26. أعرب الكتابَ في: قرأتُ الكتابَ.",
            "27. أعرب المدرسةِ في: ذهبتُ إلى المدرسةِ.",
            "28. بيّن علامة رفع الطالبانِ في: الطالبانِ مجتهدانِ.",
            "29. بيّن علامة جر المعلمينِ في: سلمتُ على المعلمينِ.",
            "30. صحح: إنَّ العلمُ نورًا، ثم فسّر التعديل.",
        ),
    ),
    PdfSection(
        "المستوى السادس - التحدي",
        "أسئلة تحليلية تتطلب تفسير السبب لا اختيار الإجابة فقط.",
        (
            "31. كيف تتغير دلالة الجملة إذا تغيرت حركة كلمة رئيسية؟",
            "32. حلل: كان الطالبانِ مجتهدينِ باستخدام الخريطة الأربع.",
            "33. قارن بين أثر كان وإن في المبتدأ والخبر.",
            "34. اكتشف الخطأ: مررتُ بالطالبُ، وصححه مع السبب.",
            "35. اكتب فقرة من ثلاث جمل ثم أعرب خمس كلمات منها.",
            "36. صمم سؤالًا نحويًا واكتب إجابته النموذجية وسببها.",
        ),
    ),
    PdfSection(
        "مفتاح الإجابة - التأسيس",
        "استخدمه بعد المحاولة، وليس قبلها.",
        (
            "1. مدرسة وصدق اسمان؛ كتب فعل ماضٍ؛ يقرأ فعل مضارع؛ في وإلى حرفان.",
            "3. نجح. 5. خطأ. 6. كتبَ، يكتبُ، اكتبْ.",
            "11. لدخول السين على الفعل المضارع. 12. التنوين من علامات الاسم.",
            "15. المعلمانِ، المعلمينِ. 16. المعلمينِ لأنها اسم مجرور بالياء.",
        ),
        note="قارن إجابتك بالسبب، لا بالكلمة النهائية فقط.",
    ),
    PdfSection(
        "مفتاح الإجابة - التحليل",
        "راجع خطوات الإعراب الأربع في كل إجابة.",
        (
            "19. الأمانة مبتدأ وفضيلة خبر. 20. فوق الطاولة شبه جملة.",
            "25. فاعل مرفوع بالضمة. 26. مفعول به منصوب بالفتحة.",
            "27. اسم مجرور بالكسرة. 28. الألف لأنه مثنى.",
            "29. الياء لأنه جمع مذكر سالم.",
            "30. إنَّ العلمَ نورٌ؛ إن تنصب الاسم وترفع الخبر.",
        ),
        note="الأسئلة 31 إلى 36 تقوّم بجودة التفسير وسلامة المثال، وليس بإجابة واحدة محفوظة.",
    ),
)


def find_arabic_font() -> Path:
    """Return an installed TrueType font with Arabic glyph support."""

    candidates = (
        Path("C:/Windows/Fonts/tahoma.ttf"),
        Path("C:/Windows/Fonts/arial.ttf"),
        Path("C:/Windows/Fonts/segoeui.ttf"),
    )
    for candidate in candidates:
        if candidate.exists():
            return candidate
    raise FileNotFoundError("An Arabic-capable TrueType font was not found.")


def rtl(text: str) -> str:
    """Shape Arabic text and return it in visual RTL order."""

    return get_display(arabic_reshaper.reshape(text))


def wrap_rtl_text(text: str, font_name: str, font_size: float, width: float) -> list[str]:
    """Wrap logical Arabic text into right-aligned visual lines."""

    words = text.split()
    lines: list[str] = []
    current: list[str] = []
    for word in words:
        candidate = " ".join((*current, word))
        if current and pdfmetrics.stringWidth(rtl(candidate), font_name, font_size) > width:
            lines.append(" ".join(current))
            current = [word]
        else:
            current.append(word)
    if current:
        lines.append(" ".join(current))
    return lines


def draw_rtl_lines(
    pdf: canvas.Canvas,
    lines: Iterable[str],
    x_right: float,
    y_top: float,
    font_name: str,
    font_size: float,
    color: Color,
    leading: float,
) -> float:
    """Draw Arabic lines and return the y coordinate below the block."""

    pdf.setFont(font_name, font_size)
    pdf.setFillColor(color)
    y = y_top
    for line in lines:
        pdf.drawRightString(x_right, y, rtl(line))
        y -= leading
    return y


def draw_pdf_background(pdf: canvas.Canvas, page_number: int, font_name: str) -> None:
    """Draw a consistent branded page background, header, and footer."""

    width, height = A4
    pdf.setFillColor(HexColor(IVORY))
    pdf.rect(0, 0, width, height, stroke=0, fill=1)
    pdf.setFillColor(HexColor(NAVY))
    pdf.roundRect(34, height - 74, width - 68, 40, 14, stroke=0, fill=1)
    pdf.setFillColor(HexColor(GOLD))
    pdf.circle(width - 58, height - 54, 9, stroke=0, fill=1)
    pdf.setFont(font_name, 12)
    pdf.setFillColor(HexColor(WHITE))
    pdf.drawRightString(width - 78, height - 59, rtl("أكاديمية النحو مع الأستاذة وسام"))
    pdf.setStrokeColor(HexColor("#D9E2EA"))
    pdf.line(42, 42, width - 42, 42)
    pdf.setFillColor(HexColor(SLATE))
    pdf.setFont(font_name, 9)
    pdf.drawRightString(width - 42, 25, rtl(f"منصة AIN التعليمية - صفحة {page_number}"))


def draw_cover(
    pdf: canvas.Canvas,
    title: str,
    subtitle: str,
    descriptor: str,
    font_name: str,
) -> None:
    """Draw a polished cover page for an Arabic course document."""

    width, height = A4
    pdf.setFillColor(HexColor(NAVY))
    pdf.rect(0, 0, width, height, stroke=0, fill=1)
    pdf.setFillColor(HexColor(BLUE))
    pdf.circle(width - 80, height - 120, 120, stroke=0, fill=1)
    pdf.setFillColor(HexColor(TEAL))
    pdf.circle(70, 100, 95, stroke=0, fill=1)
    pdf.setFillColor(HexColor(GOLD))
    pdf.roundRect(52, height - 155, 150, 34, 17, stroke=0, fill=1)
    pdf.setFont(font_name, 12)
    pdf.setFillColor(HexColor(NAVY))
    pdf.drawCentredString(127, height - 144, rtl(descriptor))
    draw_rtl_lines(pdf, [title], width - 58, height - 255, font_name, 31, HexColor(WHITE), 40)
    draw_rtl_lines(
        pdf,
        wrap_rtl_text(subtitle, font_name, 16, width - 116),
        width - 58,
        height - 305,
        font_name,
        16,
        HexColor("#DCEBFA"),
        27,
    )
    pdf.setFillColor(HexColor("#173C5D"))
    pdf.roundRect(58, 145, width - 116, 145, 22, stroke=0, fill=1)
    pdf.setFillColor(HexColor(GOLD))
    pdf.circle(width - 94, 252, 13, stroke=0, fill=1)
    draw_rtl_lines(
        pdf,
        ("افهم القاعدة", "طبّق على مثال", "اختبر نفسك", "راجع نقطة الضعف"),
        width - 120,
        250,
        font_name,
        14,
        HexColor(WHITE),
        27,
    )
    pdf.setFont(font_name, 11)
    pdf.setFillColor(HexColor("#C6D7E7"))
    pdf.drawRightString(width - 58, 68, rtl("إعداد تعليمي أصلي للاستخدام داخل منصة AIN"))


def create_pdf(
    path: Path,
    title: str,
    subtitle: str,
    descriptor: str,
    sections: Sequence[PdfSection],
) -> None:
    """Create one branded Arabic study PDF."""

    path.parent.mkdir(parents=True, exist_ok=True)
    font_path = find_arabic_font()
    font_name = "AINArabic"
    if font_name not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(font_name, str(font_path)))

    pdf = canvas.Canvas(str(path), pagesize=A4)
    pdf.setTitle(title)
    pdf.setAuthor("AIN Platform - Wesam Arabic Grammar Academy")
    draw_cover(pdf, title, subtitle, descriptor, font_name)
    pdf.showPage()

    width, height = A4
    for page_number, section in enumerate(sections, start=2):
        draw_pdf_background(pdf, page_number, font_name)
        pdf.setFillColor(HexColor(GOLD))
        pdf.roundRect(width - 155, height - 132, 113, 26, 13, stroke=0, fill=1)
        pdf.setFont(font_name, 10)
        pdf.setFillColor(HexColor(NAVY))
        pdf.drawCentredString(width - 98.5, height - 123, rtl("رحلة التأسيس"))
        draw_rtl_lines(
            pdf,
            [section.title],
            width - 46,
            height - 176,
            font_name,
            24,
            HexColor(NAVY),
            31,
        )
        subtitle_lines = wrap_rtl_text(section.subtitle, font_name, 12.5, width - 92)
        y = draw_rtl_lines(
            pdf,
            subtitle_lines,
            width - 46,
            height - 211,
            font_name,
            12.5,
            HexColor(SLATE),
            21,
        )
        y -= 20

        for index, bullet in enumerate(section.bullets, start=1):
            bullet_lines = wrap_rtl_text(bullet, font_name, 12, width - 145)
            box_height = max(48, 20 + len(bullet_lines) * 18)
            if y - box_height < 98:
                pdf.showPage()
                page_number += 1
                draw_pdf_background(pdf, page_number, font_name)
                y = height - 120
            pdf.setFillColor(HexColor(WHITE))
            pdf.setStrokeColor(HexColor("#DCE6EF"))
            pdf.roundRect(46, y - box_height + 8, width - 92, box_height, 12, stroke=1, fill=1)
            pdf.setFillColor(HexColor(BLUE if index % 2 else TEAL))
            pdf.circle(width - 68, y - 10, 12, stroke=0, fill=1)
            pdf.setFont(font_name, 9)
            pdf.setFillColor(HexColor(WHITE))
            pdf.drawCentredString(width - 68, y - 13, str(index))
            draw_rtl_lines(
                pdf,
                bullet_lines,
                width - 92,
                y - 6,
                font_name,
                12,
                HexColor(NAVY),
                18,
            )
            y -= box_height + 10

        for label, value, color in (
            ("مثال محلول", section.example, "#EAF3FF"),
            ("ملاحظة مهمة", section.note, "#FFF4D9"),
        ):
            if not value:
                continue
            value_lines = wrap_rtl_text(value, font_name, 11.5, width - 130)
            box_height = 45 + len(value_lines) * 18
            if y - box_height < 70:
                pdf.showPage()
                page_number += 1
                draw_pdf_background(pdf, page_number, font_name)
                y = height - 120
            pdf.setFillColor(HexColor(color))
            pdf.roundRect(46, y - box_height, width - 92, box_height, 14, stroke=0, fill=1)
            draw_rtl_lines(
                pdf,
                [label],
                width - 64,
                y - 23,
                font_name,
                11,
                HexColor(BLUE),
                18,
            )
            draw_rtl_lines(
                pdf,
                value_lines,
                width - 64,
                y - 48,
                font_name,
                11.5,
                HexColor(NAVY),
                18,
            )
            y -= box_height + 12

        pdf.showPage()

    pdf.save()


def pil_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    """Load an Arabic-capable Windows font for video slides."""

    bold_path = Path("C:/Windows/Fonts/tahomabd.ttf")
    return ImageFont.truetype(
        str(bold_path if bold and bold_path.exists() else find_arabic_font()),
        size,
    )


def multiline_rtl(
    draw: ImageDraw.ImageDraw,
    text: str,
    width: int,
    font: ImageFont.FreeTypeFont,
) -> list[str]:
    """Wrap Arabic text for Pillow using logical words."""

    words = text.split()
    lines: list[str] = []
    current: list[str] = []
    for word in words:
        candidate = " ".join((*current, word))
        bbox = draw.textbbox((0, 0), rtl(candidate), font=font)
        if current and bbox[2] - bbox[0] > width:
            lines.append(" ".join(current))
            current = [word]
        else:
            current.append(word)
    if current:
        lines.append(" ".join(current))
    return lines


def draw_video_frame(
    lesson: VideoLesson,
    slide_index: int,
    progress: float,
) -> Image.Image:
    """Render one animated frame for a video lesson."""

    width, height = 960, 540
    image = Image.new("RGB", (width, height), NAVY)
    draw = ImageDraw.Draw(image)
    title, body = lesson.slides[slide_index]

    for y in range(height):
        ratio = y / height
        start = (15, 42, 67)
        end = (26, 72, 105)
        color = tuple(int(start[i] + (end[i] - start[i]) * ratio) for i in range(3))
        draw.line((0, y, width, y), fill=color)

    drift = int(math.sin(progress * math.pi) * 18)
    draw.ellipse((650 + drift, -115, 1040 + drift, 275), fill=(37, 99, 235))
    draw.ellipse((-140 - drift, 360, 210 - drift, 710), fill=(15, 159, 143))
    draw.rounded_rectangle(
        (52, 52, 908, 488),
        radius=32,
        fill=(248, 250, 252),
        outline=(217, 226, 234),
        width=2,
    )
    draw.rounded_rectangle((570, 76, 872, 122), radius=23, fill=GOLD)
    draw.text(
        (721, 99),
        rtl(lesson.eyebrow),
        font=pil_font(17, bold=True),
        fill=NAVY,
        anchor="mm",
    )

    title_font = pil_font(40, bold=True)
    body_font = pil_font(25)
    body_lines = multiline_rtl(draw, body, 700, body_font)
    draw.text((846, 175), rtl(title), font=title_font, fill=NAVY, anchor="ra")
    y = 245
    for line in body_lines:
        draw.text((846, y), rtl(line), font=body_font, fill=SLATE, anchor="ra")
        y += 43

    number_color = BLUE if slide_index % 2 == 0 else TEAL
    draw.ellipse((78, 170, 178, 270), fill=number_color)
    draw.text(
        (128, 220),
        f"{slide_index + 1:02d}",
        font=pil_font(30, bold=True),
        fill=WHITE,
        anchor="mm",
    )
    draw.rounded_rectangle((78, 425, 882, 439), radius=7, fill=(220, 228, 236))
    total_progress = (slide_index + progress) / len(lesson.slides)
    draw.rounded_rectangle(
        (78, 425, 78 + int(804 * total_progress), 439),
        radius=7,
        fill=GOLD,
    )
    draw.text(
        (78, 465),
        "AIN Learning Studio",
        font=ImageFont.truetype(str(find_arabic_font()), 16),
        fill=SLATE,
    )
    draw.text(
        (882, 465),
        rtl("ملخص بصري بدون صوت"),
        font=pil_font(16),
        fill=SLATE,
        anchor="ra",
    )
    return image


def create_video(
    path: Path,
    lesson: VideoLesson,
    seconds_per_slide: int = 4,
    fps: int = 20,
) -> None:
    """Encode a browser-compatible H.264 MP4 motion lesson."""

    path.parent.mkdir(parents=True, exist_ok=True)
    container = av.open(str(path), mode="w")
    stream = container.add_stream("libx264", rate=fps)
    stream.width = 960
    stream.height = 540
    stream.pix_fmt = "yuv420p"
    stream.options = {"crf": "27", "preset": "medium", "profile": "main"}

    frames_per_slide = seconds_per_slide * fps
    for slide_index in range(len(lesson.slides)):
        for frame_index in range(frames_per_slide):
            progress = frame_index / max(1, frames_per_slide - 1)
            image = draw_video_frame(lesson, slide_index, progress)
            frame = av.VideoFrame.from_image(image)
            for packet in stream.encode(frame):
                container.mux(packet)
    for packet in stream.encode():
        container.mux(packet)
    container.close()


def copy_pdf_to_public(source: Path) -> Path:
    """Copy a generated PDF into the public course resource directory."""

    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    destination = PUBLIC_DIR / source.name
    shutil.copy2(source, destination)
    return destination


def main() -> None:
    """Generate all course study assets."""

    PDF_OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    TEMP_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

    guide = PDF_OUTPUT_DIR / "wesam-nahw-foundations-study-guide.pdf"
    workbook = PDF_OUTPUT_DIR / "wesam-nahw-foundations-workbook.pdf"
    create_pdf(
        guide,
        "دليل التأسيس في النحو",
        "ملخصات بصرية وأمثلة محلولة وخطة مراجعة لأول أربع وحدات.",
        "دليل المذاكرة",
        STUDY_GUIDE,
    )
    create_pdf(
        workbook,
        "كتاب تدريبات التأسيس",
        "ستة مستويات من التصنيف إلى التحليل، مع مفتاح إجابة مختصر.",
        "كتاب الأنشطة",
        WORKBOOK_SECTIONS,
    )
    copy_pdf_to_public(guide)
    copy_pdf_to_public(workbook)

    for lesson in VIDEOS:
        create_video(PUBLIC_DIR / f"{lesson.slug}.mp4", lesson)

    generated = (guide, workbook, *(PUBLIC_DIR / f"{item.slug}.mp4" for item in VIDEOS))
    for path in generated:
        print(f"generated: {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
