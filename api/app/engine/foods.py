"""What people eat, what is in it and which foods go together.

The numbers come from TACO (Unicamp, 4th edition), and the third column is the line there. Two copies of the table agree on them.
Cooked pasta is the raw one divided by 2.5 and tapioca is the starch with its water, because TACO has no line for them.
Milk and whey come from the usual label. The size of each portion is a draft.
"""

# id, name, group, line in TACO, one portion (kcal, protein, carbohydrate, fat), its name, its grams, what it has inside
_LIST = [
    ("arroz", "arroz", "carb", 3, (58, 1.1, 12.6, 0.1), ("colher de servir de arroz", "colheres de servir de arroz"), 45, ()),
    ("arroz_integral", "arroz integral", "carb", 1, (56, 1.2, 11.6, 0.5), ("colher de servir de arroz integral", "colheres de servir de arroz integral"), 45, ()),
    ("macarrao", "macarrão", "carb", 40, (148, 4.0, 31.2, 0.5), ("pegador de macarrão", "pegadores de macarrão"), 100, ["gluten"]),
    ("batata", "batata", "carb", 91, (72, 1.6, 16.7, 0.0), ("batata média cozida", "batatas médias cozidas"), 140, ()),
    ("batata_doce", "batata-doce", "carb", 88, (77, 0.6, 18.4, 0.1), ("pedaço de batata-doce", "pedaços de batata-doce"), 100, ()),
    ("mandioca", "mandioca", "carb", 129, (100, 0.5, 24.1, 0.2), ("pedaço de mandioca cozida", "pedaços de mandioca cozida"), 80, ()),
    ("cuscuz", "cuscuz", "carb", 533, (114, 2.2, 25.3, 0.7), ("fatia de cuscuz", "fatias de cuscuz"), 100, ()),
    ("feijao", "feijão", "bean", 561, (76, 4.8, 13.6, 0.5), ("concha de feijão", "conchas de feijão"), 100, ()),
    ("feijao_preto", "feijão preto", "bean", 567, (77, 4.5, 14.0, 0.5), ("concha de feijão preto", "conchas de feijão preto"), 100, ()),
    ("lentilha", "lentilha", "bean", 577, (93, 6.3, 16.3, 0.5), ("concha de lentilha", "conchas de lentilha"), 100, ()),
    ("frango", "frango grelhado", "main", 410, (96, 19.2, 0.0, 1.5), ("filé pequeno de frango", "filés pequenos de frango"), 60, ["animal", "meat"]),
    ("frango_desfiado", "frango desfiado", "main", 408, (65, 12.6, 0.0, 1.3), ("colher de servir de frango desfiado", "colheres de servir de frango desfiado"), 40, ["animal", "meat"]),
    ("sobrecoxa", "sobrecoxa assada", "main", 413, (163, 20.4, 0.0, 8.4), ("sobrecoxa sem pele", "sobrecoxas sem pele"), 70, ["animal", "meat"]),
    ("carne_moida", "carne moída", "main", 326, (96, 12.0, 0.0, 4.9), ("colher de servir de carne moída", "colheres de servir de carne moída"), 45, ["animal", "meat"]),
    ("bife", "bife", "main", 377, (132, 21.5, 0.0, 4.4), ("bife pequeno", "bifes pequenos"), 60, ["animal", "meat"]),
    ("carne_panela", "carne de panela", "main", 371, (97, 15.6, 0.0, 3.4), ("pedaço de carne de panela", "pedaços de carne de panela"), 50, ["animal", "meat"]),
    ("lombo", "lombo de porco", "main", 432, (105, 17.9, 0.0, 3.2), ("fatia de lombo de porco", "fatias de lombo de porco"), 50, ["animal", "meat"]),
    ("peixe", "peixe assado", "main", 301, (98, 21.3, 0.0, 0.7), ("filé pequeno de peixe", "filés pequenos de peixe"), 80, ["animal", "fish", "meat"]),
    ("salmao", "salmão", "main", 315, (183, 19.1, 0.0, 11.2), ("posta pequena de salmão", "postas pequenas de salmão"), 80, ["animal", "fish", "meat"]),
    ("atum", "atum", "main", 277, (75, 11.8, 0.0, 2.7), ("colher de servir de atum", "colheres de servir de atum"), 45, ["animal", "fish", "meat"]),
    ("sardinha", "sardinha", "main", 319, (114, 6.4, 0.0, 9.6), ("sardinha em lata", "sardinhas em lata"), 40, ["animal", "fish", "meat"]),
    ("camarao", "camarão", "main", 284, (45, 9.5, 0.0, 0.5), ("colher de servir de camarão", "colheres de servir de camarão"), 50, ["animal", "meat", "shrimp"]),
    ("ovo", "ovo", "main", 488, (73, 6.6, 0.3, 4.7), ("ovo", "ovos"), 50, ["animal", "egg"]),
    ("tofu", "tofu", "main", 584, (64, 6.6, 2.1, 4.0), ("fatia grossa de tofu", "fatias grossas de tofu"), 100, ["soy"]),
    ("alface", "alface", "veg", 78, (4, 0.5, 0.7, 0.1), ("prato de alface", "pratos de alface"), 40, ()),
    ("tomate", "tomate", "veg", 157, (15, 1.1, 3.1, 0.2), ("tomate", "tomates"), 100, ()),
    ("cenoura", "cenoura", "veg", 109, (12, 0.3, 2.7, 0.1), ("colher de servir de cenoura cozida", "colheres de servir de cenoura cozida"), 40, ()),
    ("brocolis", "brócolis", "veg", 100, (12, 1.1, 2.2, 0.2), ("colher de servir de brócolis", "colheres de servir de brócolis"), 50, ()),
    ("abobrinha", "abobrinha", "veg", 72, (11, 0.5, 1.9, 0.4), ("colher de servir de abobrinha", "colheres de servir de abobrinha"), 45, ()),
    ("couve", "couve", "veg", 116, (32, 0.6, 3.0, 2.3), ("colher de servir de couve refogada", "colheres de servir de couve refogada"), 35, ()),
    ("beterraba", "beterraba", "veg", 97, (13, 0.5, 2.9, 0.0), ("colher de servir de beterraba", "colheres de servir de beterraba"), 40, ()),
    ("repolho", "repolho", "veg", 149, (7, 0.4, 1.5, 0.1), ("colher de servir de repolho", "colheres de servir de repolho"), 40, ()),
    ("pepino", "pepino", "veg", 142, (6, 0.5, 1.2, 0.0), ("pires de pepino", "pires de pepino"), 60, ()),
    ("abobora", "abóbora", "veg", 64, (29, 0.9, 6.5, 0.4), ("pedaço de abóbora cozida", "pedaços de abóbora cozida"), 60, ()),
    ("couve_flor", "couve-flor", "veg", 118, (10, 0.6, 1.9, 0.1), ("colher de servir de couve-flor", "colheres de servir de couve-flor"), 50, ()),
    ("banana", "banana", "fruit", 182, (79, 1.0, 20.8, 0.1), ("banana", "bananas"), 80, ()),
    ("maca", "maçã", "fruit", 222, (72, 0.4, 19.7, 0.0), ("maçã", "maçãs"), 130, ()),
    ("mamao", "mamão", "fruit", 226, (60, 0.7, 15.7, 0.2), ("fatia de mamão", "fatias de mamão"), 150, ()),
    ("laranja", "laranja", "fruit", 214, (48, 1.4, 11.6, 0.2), ("laranja", "laranjas"), 130, ()),
    ("manga", "manga", "fruit", 231, (51, 0.9, 12.8, 0.2), ("fatia de manga", "fatias de manga"), 100, ()),
    ("morango", "morango", "fruit", 239, (45, 1.3, 10.2, 0.5), ("xícara de morango", "xícaras de morango"), 150, ()),
    ("uva", "uva", "fruit", 257, (49, 0.6, 12.7, 0.2), ("cacho pequeno de uva", "cachos pequenos de uva"), 100, ()),
    ("melancia", "melancia", "fruit", 235, (65, 1.8, 16.3, 0.0), ("fatia de melancia", "fatias de melancia"), 200, ()),
    ("abacaxi", "abacaxi", "fruit", 164, (39, 0.7, 9.9, 0.1), ("fatia de abacaxi", "fatias de abacaxi"), 80, ()),
    ("goiaba", "goiaba", "fruit", 200, (65, 1.3, 15.6, 0.5), ("goiaba", "goiabas"), 120, ()),
    ("abacate", "abacate", "fruit", 163, (77, 1.0, 4.8, 6.7), ("fatia de abacate", "fatias de abacate"), 80, ()),
    ("pao", "pão francês", "bread", 53, (150, 4.0, 29.3, 1.6), ("pão francês", "pães franceses"), 50, ["gluten"]),
    ("pao_integral", "pão integral", "bread", 52, (63, 2.4, 12.5, 0.9), ("fatia de pão integral", "fatias de pão integral"), 25, ["gluten"]),
    ("tapioca", "tapioca", "bread", 124, (108, 0.2, 26.4, 0.1), ("tapioca pequena", "tapiocas pequenas"), 50, ()),
    ("aveia", "aveia", "bread", 7, (59, 2.1, 10.0, 1.3), ("colher de sopa de aveia", "colheres de sopa de aveia"), 15, ["gluten"]),
    ("leite", "leite", "milk", None, (122, 6.2, 9.4, 6.6), ("copo de leite", "copos de leite"), 200, ["animal", "lactose", "milk"]),
    ("leite_sem_lactose", "leite sem lactose", "milk", None, (122, 6.2, 9.4, 6.6), ("copo de leite sem lactose", "copos de leite sem lactose"), 200, ["animal", "milk"]),
    ("leite_soja", "leite de soja", "milk", 582, (78, 4.8, 8.6, 3.2), ("copo de leite de soja", "copos de leite de soja"), 200, ["soy"]),
    ("iogurte", "iogurte natural", "filling", 448, (88, 6.9, 3.3, 5.2), ("pote de iogurte natural", "potes de iogurte natural"), 170, ["animal", "lactose", "milk"]),
    ("whey", "whey", "filling", None, (120, 24.0, 3.0, 1.5), ("dose de whey", "doses de whey"), 30, ["animal", "lactose", "milk"]),
    ("queijo_minas", "queijo minas", "filling", 461, (79, 5.2, 1.0, 6.1), ("fatia de queijo minas", "fatias de queijo minas"), 30, ["animal", "lactose", "milk"]),
    ("mussarela", "mussarela", "filling", 463, (66, 4.5, 0.6, 5.0), ("fatia de mussarela", "fatias de mussarela"), 20, ["animal", "lactose", "milk"]),
    ("azeite", "azeite", "fat", 260, (44, 0.0, 0.0, 5.0), ("colher de chá de azeite", "colheres de chá de azeite"), 5, ()),
    ("manteiga", "manteiga", "fat", 261, (36, 0.0, 0.0, 4.1), ("colher de chá de manteiga", "colheres de chá de manteiga"), 5, ["animal", "lactose", "milk"]),
    ("amendoim", "amendoim", "fat", 558, (121, 4.5, 3.7, 10.8), ("punhado de amendoim", "punhados de amendoim"), 20, ["peanut"]),
    ("pasta_amendoim", "pasta de amendoim", "fat", 558, (91, 3.4, 2.8, 8.1), ("colher de sopa de pasta de amendoim", "colheres de sopa de pasta de amendoim"), 15, ["peanut"]),
    ("castanha", "castanha de caju", "fat", 588, (114, 3.7, 5.8, 9.3), ("punhado de castanha de caju", "punhados de castanha de caju"), 20, ["nuts"]),
]  # fmt: skip

_MOST = {"carb": 4, "bean": 3, "main": 5, "veg": 2, "fruit": 2, "bread": 3, "milk": 2, "filling": 4, "fat": 3}
_MOST_OF = {
    "arroz": 7, "arroz_integral": 7, "mandioca": 5, "frango": 4, "frango_desfiado": 6, "sobrecoxa": 3, "bife": 4, "peixe": 3,
    "salmao": 3, "ovo": 3, "tofu": 4, "pao_integral": 6, "aveia": 6, "iogurte": 2, "whey": 2, "amendoim": 2,
}  # fmt: skip

# How much to buy for each gram on the plate. TACO has the raw and the cooked ones: grains keep what is not water, and meat its protein.
RAW = {
    "arroz": 0.36, "arroz_integral": 0.34, "macarrao": 0.4, "cuscuz": 0.33, "feijao": 0.23, "feijao_preto": 0.23, "lentilha": 0.27,
    "frango": 1.49, "frango_desfiado": 1.46, "sobrecoxa": 1.66, "carne_moida": 1.37, "bife": 1.65, "carne_panela": 1.45, "lombo": 1.58,
    "peixe": 1.6, "salmao": 1.24, "camarao": 1.9,
}  # fmt: skip
# Nobody buys these by weight.
COUNTED = {"ovo", "tomate", "batata", "banana", "maca", "laranja", "goiaba", "pao", "pao_integral", "iogurte", "whey", "sardinha"}

# Who eats everything gets the usual ones. These wait for who asked for them, or cannot have the usual one.
INSTEAD = {"leite_sem_lactose": ("lactose",), "leite_soja": ("milk", "vegan"), "tofu": ("vegetarian", "vegan")}

FOODS = {
    food: {
        "name": name, "group": group, "kcal": kcal, "protein": protein, "carb": carb, "fat": fat, "one": one, "many": many,
        "grams": grams, "contains": contains, "most": _MOST_OF.get(food, _MOST[group]),
        "step": 2 if food == "pao_integral" else 1,  # a sandwich takes two slices
        "instead": INSTEAD.get(food, ()), "raw": RAW.get(food, 1), "counted": food in COUNTED,
    }
    for food, name, group, _, (kcal, protein, carb, fat), (one, many), grams, contains in _LIST
}  # fmt: skip

# What each answer takes out.
AVOID = {
    "lactose": "lactose", "milk": "milk", "gluten": "gluten", "egg": "egg", "fish": "fish", "shrimp": "shrimp", "peanut": "peanut",
    "nuts": "nuts", "soy": "soy", "vegetarian": "meat", "vegan": "animal",
}  # fmt: skip

SLOTS = ("breakfast", "morning", "lunch", "snack", "dinner", "supper")


def _of(group: str) -> tuple[str, ...]:
    return tuple(food for food, f in FOODS.items() if f["group"] == group)


CARBS, BEANS, MAINS, VEGS, FRUITS, MILKS = map(_of, ("carb", "bean", "main", "veg", "fruit", "milk"))
_BREADS = ("pao", "pao_integral", "tapioca", "cuscuz")
_CHEESES = ("queijo_minas", "mussarela")
_SPREADS = ("azeite", "manteiga")
_NUTS = ("amendoim", "castanha")
_PASTE = ("pasta_amendoim",)
_WITH_NUTS = ("banana", "maca", "uva", "laranja", "goiaba", "mamao", "manga", "abacaxi")
_WITH_CHEESE = ("banana", "goiaba", "uva", "maca", "mamao")
_WITH_YOGURT = ("banana", "morango", "mamao", "manga", "uva", "maca")
_ANY, _EARLY, _BITE = ("breakfast", "morning", "snack", "supper"), ("breakfast", "snack", "dinner"), ("morning", "snack", "supper")

# The meals that are not a plate: name, when, what is always there (all the combinations are tried) and what may come along.
LIGHT = [
    ("{0} com ovo", _EARLY, (_BREADS, ("ovo",)), (_SPREADS, MILKS)),
    ("{0} com ovo e {2}", _EARLY, (_BREADS, ("ovo",), _CHEESES), (MILKS,)),
    ("{0} com {1}", (*_ANY, "dinner"), (_BREADS, _CHEESES), (MILKS, FRUITS)),
    ("{0} com {1}", ("snack", "dinner"), (_BREADS, ("frango_desfiado", "atum")), (_SPREADS, FRUITS)),
    ("{0} com tofu mexido", _EARLY, (_BREADS, ("tofu",)), (("azeite",), MILKS)),
    ("{0} com pasta de amendoim e banana", _ANY, (("pao", "pao_integral", "tapioca"), ("pasta_amendoim",), ("banana",)), (MILKS,)),
    ("Vitamina de {1} com aveia", _ANY, (MILKS, ("banana", "morango", "mamao", "abacate", "manga"), ("aveia",)), (("whey",), _PASTE)),
    ("Iogurte com {1} e aveia", _ANY, (("iogurte",), _WITH_YOGURT, ("aveia",)), (("whey",), _NUTS)),
    ("Mingau de aveia com banana", _ANY, (MILKS, ("aveia",), ("banana",)), (_PASTE,)),
    ("Whey com {1}", _BITE, (("whey",), MILKS), (FRUITS,)),
    ("{0} com {1}", _BITE, (_WITH_NUTS, _NUTS), (MILKS,)),
    ("{0} com {1}", _BITE, (("banana", "maca", "morango"), _PASTE), (MILKS,)),
    ("Queijo com {1}", _BITE, (_CHEESES, _WITH_CHEESE), (_NUTS,)),
    ("Ovos cozidos e {1}", _BITE, (("ovo",), _WITH_NUTS), (_NUTS,)),
    ("Panqueca de banana e aveia", _ANY, (("ovo",), ("banana",), ("aveia",)), (MILKS, _PASTE)),
    ("Batata-doce com {1}", ("snack", "dinner"), (("batata_doce",), ("frango_desfiado", "ovo", "atum")), (("azeite",),)),
]  # fmt: skip
DRINKS = ("Vitamina", "Whey")  # easier for who gets full too soon

# Less common or dearer, so they show up less. A draft.
RARE = {"salmao", "camarao", "sardinha", "lombo", "lentilha", "mandioca", "castanha", "macarrao", "cuscuz"}

# Mains that go with pasta, and mains that only go with rice or pasta.
WITH_PASTA = ("frango", "frango_desfiado", "carne_moida", "carne_panela", "atum", "sardinha", "camarao", "tofu")
NOT_WITH_ROOTS = ("atum", "sardinha", "camarao")
