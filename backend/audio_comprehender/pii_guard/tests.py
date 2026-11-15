"""Тесты маскирования. Запуск: python -m unittest pii_guard.tests -v"""
import unittest
from dataclasses import dataclass

from audio_comprehender.pii_guard import redact_report_dict, redact_text, redact_transcript


def masked(text, role=None):
    return redact_text(text, role).text


class PhoneAndNumbers(unittest.TestCase):
    def test_phone_formats(self):
        for raw in ["+7 (916) 123-45-67", "8 916 123 45 67", "89161234567", "8-916-123-45-67", "255-12-34"]:
            self.assertEqual(masked(f"мой телефон {raw} звоните"), "мой телефон [ТЕЛЕФОН] звоните", raw)

    def test_spoken_phone(self):
        text = "запишите телефон восемь девятьсот шестнадцать сто двадцать три сорок пять шестьдесят семь спасибо"
        self.assertEqual(masked(text), "запишите телефон [ТЕЛЕФОН] спасибо")

    def test_documents(self):
        self.assertEqual(masked("паспорт серия 45 12 номер 345678"), "паспорт серия [НОМЕР] номер [НОМЕР]")
        self.assertIn("[НОМЕР]", masked("мой снилс 123-456-789 01"))
        self.assertIn("[НОМЕР]", masked("инн 366512345678"))

    def test_scores_and_dates_are_kept(self):
        for text in [
            "у меня 225 баллов по трем предметам",
            "приём документов до 20 июля",
            "в 2026 году проходной был 239",
            "оценки 90 80 55 70",
            "срок подачи 20.07.2026",
            "до 25 числа нужно подать согласие",
        ]:
            self.assertEqual(masked(text), text, text)


class Email(unittest.TestCase):
    def test_email(self):
        self.assertEqual(masked("пишите на ivan.petrov@mail.ru пожалуйста"), "пишите на [EMAIL] пожалуйста")

    def test_spoken_email(self):
        self.assertEqual(masked("моя почта ivan собака mail точка ru"), "моя почта [EMAIL]")


class Names(unittest.TestCase):
    def test_intro_trigger(self):
        self.assertEqual(
            masked("здравствуйте меня зовут ольга сергеевна слушаю вас"),
            "здравствуйте меня зовут [ФИО] слушаю вас",
        )
        self.assertEqual(masked("меня зовут ратмир кузнецов я хочу поступать"), "меня зовут [ФИО] я хочу поступать")

    def test_dictionary_names(self):
        self.assertEqual(masked("я иван петров звоню по поводу поступления"), "я [ФИО] звоню по поводу поступления")
        self.assertEqual(masked("мою дочь зовут анна"), "мою дочь зовут [ФИО]")
        self.assertEqual(masked("передайте ивану петровичу привет"), "передайте [ФИО] привет")
        self.assertEqual(masked("олег иванович подскажите"), "[ФИО] подскажите")

    def test_ambiguous_names_only_in_context(self):
        self.assertEqual(masked("есть надежда на бюджет"), "есть надежда на бюджет")
        self.assertEqual(masked("это любовь к математике"), "это любовь к математике")
        self.assertEqual(masked("прочитал роман про поступление"), "прочитал роман про поступление")
        self.assertEqual(masked("меня зовут роман"), "меня зовут [ФИО]")

    def test_question_about_name_is_kept(self):
        self.assertEqual(masked("как вас зовут"), "как вас зовут")
        self.assertEqual(masked("представьтесь пожалуйста"), "представьтесь пожалуйста")

    def test_common_words_not_masked(self):
        for text in [
            "приемная комиссия добрый день",
            "женщина вы не одна звоните что вы хотели",
            "не 10 опять читать правила надо",
            "документ не загрузили наверное это ваши проблемы",
            "золотой значок гто дает дополнительные баллы",
            "можно выбрать до пяти направлений расставить приоритеты",
        ]:
            self.assertEqual(masked(text), text, text)


class BirthAndAddress(unittest.TestCase):
    def test_birth_date(self):
        self.assertEqual(masked("я родился пятого мая две тысячи пятого года"), "я родился [ДАТА_РОЖДЕНИЯ]")
        self.assertEqual(masked("дата рождения 12.05.2005"), "дата рождения [ДАТА_РОЖДЕНИЯ]")
        self.assertEqual(masked("я родилась в воронеже"), "я родилась в воронеже")

    def test_address(self):
        self.assertEqual(masked("живу на улице ленина дом 5 квартира 12 это далеко"), "живу на [АДРЕС] это далеко")
        self.assertEqual(masked("на улице холодно сегодня"), "на улице холодно сегодня")
        self.assertEqual(masked("мой адрес воронеж ленина пять"), "мой адрес [АДРЕС]")

    def test_manager_address_and_dates_are_kept(self):
        text = "приходите на проспект московский дом 14 это главный корпус"
        self.assertEqual(masked(text, role="manager"), text)
        self.assertIn("[АДРЕС]", masked(text))


class General(unittest.TestCase):
    def test_idempotent(self):
        once = masked("меня зовут иван иванов мой номер 8 916 123 45 67")
        self.assertEqual(masked(once), once)

    def test_counts(self):
        result = redact_text("меня зовут иван иванов мой телефон 8 916 123 45 67 почта a@b.ru")
        self.assertEqual(result.counts, {"PERSON": 1, "PHONE": 1, "EMAIL": 1})

    def test_empty(self):
        self.assertEqual(masked(""), "")
        self.assertEqual(masked("   "), "   ")


@dataclass(frozen=True)
class Seg:
    speaker: str
    start: float
    end: float
    text: str


@dataclass
class Transcript:
    segments: list
    manager_speaker: str


class TranscriptAndReport(unittest.TestCase):
    def test_transcript(self):
        transcript = Transcript(
            segments=[
                Seg("SPEAKER_00", 0, 3, "приемная комиссия меня зовут ольга сергеевна"),
                Seg("SPEAKER_01", 3, 9, "я иван петров мой телефон 8 916 123 45 67 живу на улице ленина дом 5"),
            ],
            manager_speaker="SPEAKER_00",
        )
        new, counts = redact_transcript(transcript)
        self.assertEqual(new.segments[0].text, "приемная комиссия меня зовут [ФИО]")
        self.assertEqual(new.segments[1].text, "я [ФИО] мой телефон [ТЕЛЕФОН] живу на [АДРЕС]")
        self.assertEqual(new.segments[1].start, 3)
        # исходный объект не изменён
        self.assertIn("ольга", transcript.segments[0].text)
        self.assertEqual(counts["PERSON"], 2)

    def test_report_dict(self):
        report = {
            "audio_path": "/app/media/calls/2026/10/3f2a9c.wav",
            "analyzer_version": "a228a71",
            "final_score": 7.0,
            "flags": ["Рискованные формулировки: «меня зовут иван петров, гарантирую»"],
            "text_analysis": {
                "justification": "Консультант Ольга Сергеевна ответила, номер 89161234567",
                "risky_statements": ["«мой телефон 8 916 123 45 67»"],
            },
            "emotion_analysis": {"timeline": [{"start": 0, "end": 3, "text": "меня зовут ольга", "emotion": "neutral"}]},
            "transcript": [{"role": "client", "start": 0, "end": 2, "text": "я иван петров"}],
        }
        cleaned, counts = redact_report_dict(report)
        self.assertEqual(cleaned["audio_path"], report["audio_path"])
        self.assertEqual(cleaned["final_score"], 7.0)
        self.assertEqual(cleaned["transcript"][0]["text"], "я [ФИО]")
        self.assertEqual(cleaned["emotion_analysis"]["timeline"][0]["text"], "меня зовут [ФИО]")
        self.assertEqual(cleaned["emotion_analysis"]["timeline"][0]["emotion"], "neutral")
        self.assertNotIn("89161234567", cleaned["text_analysis"]["justification"])
        self.assertNotIn("916", cleaned["text_analysis"]["risky_statements"][0])
        self.assertGreater(counts["PERSON"], 0)


class RealTranscripts(unittest.TestCase):
    """Реплики из тестовых звонков не должны меняться (кроме имени консультанта)."""

    LINES = [
        "почему у вас никто не берет трубку я звоню уже 3 час",
        "что я хотела моей дочери не засчитали оттестат с отличием это же 10 баллов",
        "вы как со мной разговариваете я жалобу напишу ректору",
        "здравствуйте я хочу поступать на прикладную информатику у меня по трем предметам 238 баллов я пройду на бюджет",
        "в прошлом году последний зачисленный на бюджет по этому направлению имел 242 балла с учетом индивидуальных достижений",
        "это дополнительные баллы до 10 в сумме например актестат с отличием золотой знак кто волонтерская деятельность",
        "здравствуйте у меня 225 баллов хочу на программную инженерию есть шансы на бюджет",
        "не переживайте я тут 10 лет работаю я вижу кто проходит вы пройдете",
        "да через госуслуги удобнее всего оригинал актестата в этом случае приносить не нужно",
    ]

    def test_unchanged(self):
        for line in self.LINES:
            self.assertEqual(masked(line), line, line)

    def test_consultant_intro(self):
        self.assertEqual(
            masked("приемная комиссия здравствуйте меня зовут ольга сергиевна слушаю вас"),
            "приемная комиссия здравствуйте меня зовут [ФИО] слушаю вас",
        )


if __name__ == "__main__":
    unittest.main()