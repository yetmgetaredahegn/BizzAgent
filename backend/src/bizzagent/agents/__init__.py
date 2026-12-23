"""Drafting agents (docs/product/slice-builder.md B3, B4, B12).

Each makes one structured model call and checks the answer with code. None of
them saves a fact or contacts anyone: a person confirms every result.
"""

LANGUAGES = {"en": "English", "am": "Amharic", "om": "Afaan Oromo"}
