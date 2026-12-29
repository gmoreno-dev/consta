"""Meals that add up to the protein of the day. Only protein: a real diet is a nutritionist's job.

The protein of each food comes from TACO (Unicamp, 4th edition). Whey and milk come from the usual label.
The size of each portion (a ladle, a small fillet) is a draft.
"""

KINDS = ("beef", "chicken", "pork", "fish", "egg", "dairy", "whey")
SLOTS = ("breakfast", "lunch", "snack", "dinner")
_MAIN, _LIGHT = ("lunch", "dinner"), ("snack",)

_BREAD, _RICE, _BEANS, _PASTA, _OATS, _FRUIT = 4.0, 2.5, 6.7, 8.0, 4.2, 1.0
_MILK, _SOY_MILK, _EGG, _CHEESE, _YOGURT, _WHEY = 6.0, 4.8, 6.65, 5.2, 7.0, 24.0
_TOFU, _PEANUTS, _LENTILS, _TUNA, _MINCE = 6.6, 6.7, 8.8, 11.8, 12.0

_egg = ("ovo", "ovos", _EGG)
_mince = ("colher de servir de carne moída", "colheres de servir de carne moída", _MINCE)
_tuna = ("colher de servir de atum", "colheres de servir de atum", _TUNA)
_tofu = ("fatia grossa de tofu", "fatias grossas de tofu", _TOFU)
_cheese = ("fatia de queijo minas", "fatias de queijo minas", _CHEESE)

# id, name, when, kinds of food people avoid, protein of what is fixed, the part that changes with the person, most of it.
# The first ones are what the app suggests. The ids never change: they are in people's settings.
_LIST = [
    (1, "Pão com ovo e leite", ("breakfast",), ("egg", "dairy"), _BREAD + _MILK, _egg, 4),
    (7, "Arroz, feijão e frango", _MAIN, ("chicken",), _RICE + _BEANS, ("filé pequeno de frango", "filés pequenos de frango", 19.2), 4),
    (16, "Sanduíche de frango", ("snack", "dinner"), ("chicken",), _BREAD, ("colher de servir de frango desfiado", "colheres de servir de frango desfiado", 12.6), 4),
    (9, "Arroz, feijão e carne moída", _MAIN, ("beef",), _RICE + _BEANS, _mince, 5),
    (15, "Omelete com queijo e salada", _MAIN, ("egg", "dairy"), 2 * _CHEESE, _egg, 5),
    (2, "Ovos mexidos com queijo e pão", ("breakfast",), ("egg", "dairy"), _BREAD + _CHEESE, _egg, 5),
    (3, "Iogurte com aveia, banana e whey", ("breakfast", "snack"), ("dairy", "whey"), _YOGURT + _OATS + _FRUIT, ("dose de whey", "doses de whey", _WHEY), 2),
    (4, "Pão com queijo e café com leite", ("breakfast",), ("dairy",), _BREAD + _MILK, _cheese, 5),
    (25, "Tapioca com ovo e queijo", ("breakfast", "snack"), ("egg", "dairy"), _CHEESE, _egg, 5),
    (8, "Arroz, feijão e bife", _MAIN, ("beef",), _RICE + _BEANS, ("bife pequeno", "bifes pequenos", 21.5), 4),
    (10, "Arroz, feijão e peixe", _MAIN, ("fish",), _RICE + _BEANS, ("filé de peixe", "filés de peixe", 26.6), 3),
    (14, "Arroz, feijão e lombo de porco", _MAIN, ("pork",), _RICE + _BEANS, ("fatia de lombo", "fatias de lombo", 17.9), 4),
    (11, "Arroz, feijão e ovo", _MAIN, ("egg",), _RICE + _BEANS, _egg, 5),
    (12, "Macarrão com carne moída", _MAIN, ("beef",), _PASTA, _mince, 5),
    (13, "Macarrão com atum", _MAIN, ("fish",), _PASTA, _tuna, 5),
    (17, "Arroz com lentilha", _MAIN, (), _RICE, ("concha de lentilha", "conchas de lentilha", _LENTILS), 5),
    (18, "Arroz, feijão e tofu", _MAIN, (), _RICE + _BEANS, _tofu, 5),
    (19, "Whey com leite", _LIGHT, ("dairy", "whey"), _MILK, ("dose de whey", "doses de whey", _WHEY), 2),
    (23, "Sanduíche de atum", ("snack", "dinner"), ("fish",), _BREAD, _tuna, 5),
    (21, "Ovos cozidos e uma fruta", _LIGHT, ("egg",), _FRUIT, _egg, 5),
    (20, "Iogurte com aveia", _LIGHT, ("dairy",), _OATS, ("pote de iogurte natural", "potes de iogurte natural", _YOGURT), 4),
    (22, "Queijo com banana", _LIGHT, ("dairy",), _FRUIT, _cheese, 5),
    (5, "Pão com tofu mexido e leite de soja", ("breakfast",), (), 2 * _BREAD + _SOY_MILK, _tofu, 5),
    (6, "Vitamina de banana, aveia e leite de soja", ("breakfast", "snack"), (), 1.5 * _SOY_MILK + _OATS + _FRUIT, ("punhado de amendoim", "punhados de amendoim", _PEANUTS), 4),
    (24, "Amendoim e uma fruta", _LIGHT, (), _FRUIT, ("punhado de amendoim", "punhados de amendoim", _PEANUTS), 5),
]  # fmt: skip

MEALS = [
    {"id": n, "name": name, "slots": slots, "kinds": kinds, "base": base, "one": one, "many": many, "each": each, "most": most}
    for n, name, slots, kinds, base, (one, many, each), most in _LIST
]


def others(slot: str, avoid: set[str], out: set[int]) -> list[dict]:
    """What can take a place in this meal, the usual suggestion first."""
    return [m for m in MEALS if slot in m["slots"] and not avoid & set(m["kinds"]) and m["id"] not in out]
