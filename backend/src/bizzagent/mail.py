"""Sends the few messages the service itself writes. It never contacts anyone else for a user."""

import logging
import smtplib
import ssl
from email.message import EmailMessage

from bizzagent.config import settings

logger = logging.getLogger(__name__)

#: am and om are drafts until a native reviewer signs off (docs/i18n/LANGUAGE_SUPPORT.md).
TEXT = {
    "reset": {
        "en": (
            "Choose a new BizzAgent password",
            "Open this link to choose a new password. It works once, for {minutes} minutes:\n\n"
            "{link}\n\n"
            "If you did not ask for this, ignore this message. Your password stays the same.\n",
        ),
        "am": (
            "አዲስ የቢዝኤጀንት የይለፍ ቃል ይምረጡ",
            "አዲስ የይለፍ ቃል ለመምረጥ ይህን ሊንክ ይክፈቱ። የሚሠራው አንድ ጊዜ፣ ለ{minutes} ደቂቃዎች ነው፦\n\n"
            "{link}\n\n"
            "ይህን ካልጠየቁ መልእክቱን ይተዉት። የይለፍ ቃልዎ አይቀየርም።\n",
        ),
        "om": (
            "Jecha darbii BizzAgent haaraa filadhu",
            "Jecha darbii haaraa filachuuf geessituu kana bani. Yeroo tokko qofa, "
            "daqiiqaa {minutes}f hojjeta:\n\n"
            "{link}\n\n"
            "Yoo ati hin gaafanne ta'e ergaa kana dhiisi. Jechi darbii kee hin jijjiiramu.\n",
        ),
    },
    "confirm": {
        "en": (
            "Confirm your email for BizzAgent",
            "Someone used this address for a BizzAgent account. If it was you, open this link to "
            "confirm it. It works once, for {hours} hours:\n\n"
            "{link}\n\n"
            "If it was not you, ignore this message.\n",
        ),
        "am": (
            "ለቢዝኤጀንት ኢሜይልዎን ያረጋግጡ",
            "ይህ ኢሜይል ለቢዝኤጀንት መለያ ጥቅም ላይ ውሏል። እርስዎ ከሆኑ ለማረጋገጥ ይህን ሊንክ ይክፈቱ። "
            "የሚሠራው አንድ ጊዜ፣ ለ{hours} ሰዓታት ነው፦\n\n"
            "{link}\n\n"
            "እርስዎ ካልሆኑ መልእክቱን ይተዉት።\n",
        ),
        "om": (
            "Imeelii kee BizzAgent'f mirkaneessi",
            "Imeeliin kun herrega BizzAgent'f fayyadameera. Yoo si ta'e, mirkaneessuuf geessituu "
            "kana bani. Yeroo tokko qofa, sa'aatii {hours}f hojjeta:\n\n"
            "{link}\n\n"
            "Yoo si hin taane ergaa kana dhiisi.\n",
        ),
    },
    "moved": {
        "en": (
            "Your BizzAgent account has a new email",
            "Your BizzAgent account now uses another email address, so this one no longer opens it."
            "\n\nIf you did not change it, answer this message right away.\n",
        ),
        "am": (
            "የቢዝኤጀንት መለያዎ አዲስ ኢሜይል አለው",
            "የቢዝኤጀንት መለያዎ አሁን ሌላ ኢሜይል ይጠቀማል። ይህ ኢሜይል ከእንግዲህ መለያውን አይከፍትም።"
            "\n\nእርስዎ ካልቀየሩት ወዲያውኑ ለዚህ መልእክት ምላሽ ይስጡ።\n",
        ),
        "om": (
            "Herregni BizzAgent kee imeelii haaraa qaba",
            "Herregni BizzAgent kee amma imeelii biraa fayyadama. Imeeliin kun kana booda hin banu."
            "\n\nYoo ati hin jijjiirre ta'e, ergaa kanaaf dafii deebii kenni.\n",
        ),
    },
}


def send(to: str, name: str, language: str, **values: str | int) -> bool:
    """True when the mail server accepted the message. The connection is always encrypted."""
    subject, body = TEXT[name].get(language, TEXT[name]["en"])
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.mail_from
    message["To"] = to
    message.set_content(body.format(**values))
    tls = ssl.create_default_context()
    try:
        server: smtplib.SMTP
        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(settings.smtp_host, 465, timeout=20, context=tls)
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20)
        with server:
            if settings.smtp_port != 465:
                server.starttls(context=tls)
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password.get_secret_value())
            server.send_message(message)
    except (OSError, smtplib.SMTPException) as error:
        # The type only: the text of a refusal can contain the address.
        logger.error("mail %s was not sent: %s", name, type(error).__name__)
        return False
    return True
