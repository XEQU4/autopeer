from app.extraction_schemas import ExtractionOutput

FIXTURE_MODEL = "authentication-log-example-v1"
SAMPLE = {
    "title": "Authentication-log analysis (demo)",
    "summary": "Our team built a tool for examining authentication logs.",
    "personal_role": "Python developer",
    "personal_contribution": (
        "I wrote Python scripts to parse authentication logs "
        "and identify repeated failed sign-ins. "
        "My teammate configured Docker."
    ),
}


def fixture_output(language: str) -> ExtractionOutput:
    russian = language == "ru"
    return ExtractionOutput.model_validate(
        {
            "suggestions": [
                {
                    "canonical_skill": "Python",
                    "category": "programming_language",
                    "usage_context": "Разбор журналов аутентификации скриптами."
                    if russian
                    else "Parsing authentication logs with scripts.",
                    "source_excerpt": "I wrote Python scripts to parse authentication logs "
                    "and identify repeated failed sign-ins.",
                    "evidence_level": "self_reported",
                    "requires_confirmation": True,
                    "confidence_note": (
                        "Личное использование указано в тексте; Docker настроил "
                        "другой участник. Нужна проверка пользователя."
                    )
                    if russian
                    else (
                        "Personal use is stated in the text; a teammate configured Docker. "
                        "Awaiting user review."
                    ),
                }
            ],
            "questions": [],
        }
    )
