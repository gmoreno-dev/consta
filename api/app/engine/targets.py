def protein_target(weight_kg: float) -> int:
    return round(weight_kg * 1.6)


def protein_done(eaten_g: int, weight_kg: float) -> bool:
    return eaten_g >= round(weight_kg * 1.4)  # draft: close enough counts


def water_target_ml(sex: str | None) -> int:
    return 2500 if sex == "male" else 2000
