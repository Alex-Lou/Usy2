"""(◕ᴗ◕) Builds MemoChat's kaomoji catalogue: French categories, each kaomoji with its way of living.

Source: kaomoji-collection 1.0.0 (npm, MIT, (c) 2026 Kaomojiya, kaomojiya.org), its categories/*.json.
Cleaned: no word stuck to a face (Japanese or Latin), no emoji, no control or direction marks, no
weapon, no rude gesture, no cartoon character under someone's rights, 3 to 22 signs; each kept once.

Usage: python3 -I frontend/scripts/kaomoji_catalogue.py <the package's folder> frontend/src/features/messages/kaomoji-data
Reads the package's data only (never runs anything from it); writes index.json (the categories) and
one <id>.json per category ([kaomoji, life] pairs, the most telling first), loaded by MemoChat on demand.
"""
import html
import json
import os
import re
import sys
import unicodedata

SRC, OUT = sys.argv[1], sys.argv[2]

# group, id, name, icon, hue, default life, Japanese source categories
CATS = [
    ("Visages", "content", "Content", "😊", 48, "bounce", "smile happy nikkori niconico sumairu genki ukiuki tanoshii yorokobu waai yatta weei yeay hokkori yokatta iyashi relax yurui ho"),
    ("Visages", "rire", "Mort de rire", "😂", 38, "laugh", "ahaha kerakera bakushou kusukusu fufufu uhuhu ehehe nakiwarai muhuhu guhah bufo omoshiroi kusa"),
    ("Visages", "amour", "Amour", "💗", 340, "beat", "love heart kyun meromero dokidoki uttori zukyun toutoi"),
    ("Visages", "bisous", "Bisous", "💋", 350, "kiss", "kiss chu"),
    ("Visages", "calins", "Câlins", "🤗", 325, "hug", "hug dakitsuku gyu ichaicha nakayoshi surisuri amaeru nakama"),
    ("Visages", "mignon", "Tout mignon", "🌸", 300, "float", "cute kyururun yumekawa fuwafuwa mofumofu mochimochi munimuni chokon kigou paa akachan shabondama ribbon"),
    ("Visages", "excite", "Trop hâte", "🤩", 52, "bounce", "wakuwaku wakuteka tanoshimi koufun tension-takai sowasowa kyaa"),
    ("Visages", "gene", "Gêne", "☺️", 12, "blush", "hazukashii shy mojimoji tehe tehepero iyan achaa"),
    ("Visages", "clin", "Clin d'œil", "😉", 58, "wink", "wink"),
    ("Visages", "fier", "Fier", "😎", 205, "pose", "doya ehhen kiraan kakkoii sunglasses shakiin kiri funsu glasses"),
    ("Visages", "surpris", "Surpris", "😮", 188, "jolt", "surprise shock gaan e hah ka nandato guruguru"),
    ("Visages", "emu", "Ému", "🥹", 222, "cry", "kando happy-tears uruuru"),
    ("Visages", "triste", "Triste", "😢", 212, "cry", "sad cry een shobon shonbori gakkari ochikkomu tohoho pien sabishii buwaa uwaan shun shinmiri tsurai owata"),
    ("Visages", "boude", "Boude", "😤", 22, "huff", "pui suneru fukurettsura buu punpun fuman muu tsuntsun ijikeru"),
    ("Visages", "fache", "Fâché", "😠", 2, "rage", "angry oko iraira mukatsuku bikibiki pikipiki meramera gununu kuyashii miken-shiwa gorua"),
    ("Visages", "peur", "Peur", "😱", 268, "tremble", "scary obieru gakuburu hawawa awateru aseru asease sweat fuan kinchou shinpai tasukete zawazawa"),
    ("Visages", "dodo", "Dodo", "😴", 255, "sleep", "nemui neru suyaa good-night akubi futon"),
    ("Visages", "fatigue", "Épuisé", "🫠", 245, "melt", "tired guttari shindoi otsukaresama tokeru gessori tameiki"),
    ("Visages", "pense", "Hmm…", "🤔", 175, "think", "kangaeru gimon hatena wakaranai kubiwokashigeru nayamu konwaku komaru fumufumu naruhodo understand hirameku omou n hanya"),
    ("Visages", "regard", "Ce regard", "👀", 160, "stare", "jii jitome magao pokaan tooime su"),
    ("Visages", "bof", "Bof", "😑", 92, "shrug", "yareyare akireru donbiki uun mendokusai tobokeru herahera nigawarai tsu oteage zannen haa"),
    ("Visages", "malice", "Malice", "😏", 285, "sly", "niyaniya ninmari nichaa waruikao sneaky naisho hisohiso shizukani kosokoso"),
    ("Visages", "miam", "Miam", "😋", 28, "chew", "delicious umai taberu mogumogu mushamusha itadakimasu gochisousama drooling jururi gokuri rice raamen takoyaki"),
    ("Visages", "boire", "À boire", "☕", 32, "sip", "cafe ocha nomu gokugoku kanpai beer"),
    ("Visages", "malade", "Patraque", "🤧", 120, "sneeze", "kushami seki odaijini itai atsui samui"),
    ("Gestes", "coucou", "Coucou", "👋", 155, "wave", "tewofuru byebye aisatsu good-morning konbanwa matane sayounara okaeri tadaima ittekimasu itterasshai kyoshu ooi hai nee"),
    ("Gestes", "viens", "Viens par ici", "🫴", 330, "beckon", "oide yobu kocchiminina hipparu yubisashi"),
    ("Gestes", "court", "Ça court", "🏃", 140, "run", "run dash nigeru zusaa dokodoko sa"),
    ("Gestes", "marche", "Ça marche", "🚶", 135, "walk", "aruku tokotoko tobotobo runrun"),
    ("Gestes", "vole", "Ça vole", "🕊️", 195, "fly", "boon tobu hane wing biyoon"),
    ("Gestes", "danse", "Ça danse", "💃", 300, "dance", "dance norinori uupaaruupaa wasshoi yureru zuizui"),
    ("Gestes", "musique", "Musique", "🎤", 280, "dance", "utau karaoke kuchibue"),
    ("Gestes", "hourra", "Hourra", "🙌", 45, "cheer", "banzai gyapi kita eieio"),
    ("Gestes", "bravo", "Bravo", "👏", 50, "clap", "applause pachipachi congratulations cracker"),
    ("Gestes", "top", "Top", "👍", 140, "pose", "good-job iine saikou sugoi erai ok peace haitacchi gu salute"),
    ("Gestes", "force", "On y va", "💪", 25, "flex", "yossha gutts-pose ganbaru power mukimuki furefure ouen ude goo"),
    ("Gestes", "merci", "Merci", "🙏", 168, "bow", "thanks orei pray ogamu please yoroshiku"),
    ("Gestes", "pardon", "Pardon", "🙇", 210, "bow", "sorry ayamaru sumimasen moushiwakenai dogeza bow"),
    ("Gestes", "cadeau", "Pour toi", "🎁", 335, "give", "ageru douzo sashidasu watasu tegami hankachi"),
    ("Gestes", "caresse", "Caresse", "🫳", 318, "pat", "nadenade naderu iikoiiko yoshiyoshi"),
    ("Gestes", "cache", "Coucou caché", "🙈", 95, "peek", "peek chirachira kakureru kyorokyoro sagasu kieru"),
    ("Gestes", "table", "Table renversée", "🔄", 8, "flip", "chabudaigaeshi throw poi suteru"),
    ("Gestes", "crise", "Crise", "🤯", 6, "rage", "jitabata abareru banban atamakakaeru gyaa"),
    ("Gestes", "affale", "Affalé", "🫠", 240, "flop", "goron gorogoro fall zuko kizetsu yarareta"),
    ("Gestes", "magie", "Magie", "✨", 265, "magic", "magic beam kirakira majo angel pikapika"),
    ("Gestes", "ouinon", "Oui / Non", "🙆", 120, "nod", "nodding dame muri nainai"),
    ("Gestes", "boulot", "Au boulot", "💻", 205, "type", "pasokon benkyou memo check pochipochi kamera"),
    ("Animaux", "chats", "Chats", "🐱", 155, "cat", "cat nyaa nikukyuu"),
    ("Animaux", "chiens", "Chiens", "🐶", 30, "wag", "dog"),
    ("Animaux", "ours", "Ours", "🐻", 28, "sway", "kuma"),
    ("Animaux", "lapins", "Lapins", "🐰", 330, "hop", "rabbit"),
    ("Animaux", "oiseaux", "Oiseaux", "🐤", 50, "hop", "tori hiyoko pengin ahiru kamome karasu"),
    ("Animaux", "mer", "La mer", "🐙", 195, "swim", "fish tako ika kani kurage same azarashi shirasu unagi"),
    ("Animaux", "foret", "La forêt", "🦊", 25, "hop", "kitsune tanuki momonga hamusutaa kaeru"),
    ("Animaux", "zoo", "Le zoo", "🦁", 38, "sway", "lion tora gorira horse buta"),
    ("Animaux", "fantomes", "Fantômes & cie", "👻", 270, "float", "obake oni tengu"),
    ("Fêtes", "anniv", "Anniversaire", "🎂", 330, "cheer", "birthday"),
    ("Fêtes", "valentin", "Saint-Valentin", "💝", 345, "beat", "valentine bara"),
    ("Fêtes", "noel", "Noël", "🎄", 140, "sway", "kurisumasu"),
    ("Fêtes", "nouvelan", "Nouvel an", "🎍", 10, "cheer", "oshogatsu"),
    ("Fêtes", "halloween", "Halloween", "🎃", 28, "float", "halloween kabocha"),
    ("Fêtes", "ete", "L'été", "☀️", 45, "bounce", "natsu sun taiyou hanabi matsuri"),
    ("Fêtes", "hiver", "L'hiver", "❄️", 200, "tremble", "yuki"),
    ("Fêtes", "printemps", "Printemps", "🌷", 120, "sway", "haru hana happa nyokinyoki"),
    ("Fêtes", "automne", "Automne", "🍂", 25, "sway", "aki"),
    ("Fêtes", "pluie", "Il pleut", "☔", 205, "rain", "ame"),
    ("Fêtes", "nuit", "La nuit", "🌙", 250, "twinkle", "tsuki nagareboshi star"),
    ("Fêtes", "sortie", "Sorties", "🎬", 280, "bounce", "eiga camp basu"),
]

# French words a search finds each category by (besides its name).
WORDS = {
    "content": "content contente heureux heureuse joie sourire smile cool", "rire": "rire mdr lol ptdr haha drôle marrant",
    "amour": "amour aime love coeur cœur je t'aime amoureux amoureuse", "bisous": "bisou bisous kiss smack",
    "calins": "calin câlin câlins serrer étreinte", "mignon": "mignon mignonne kawaii chou", "excite": "hâte impatient excité",
    "gene": "gêne gêné timide rougir oups", "clin": "clin oeil œil", "fier": "fier fière cool classe lunettes",
    "surpris": "surpris surprise choc quoi wow", "emu": "ému émue émotion larme", "triste": "triste pleure pleurer larmes snif",
    "boude": "boude bouder vexé", "fache": "fâché colère énervé grr", "peur": "peur stress angoisse panique",
    "dodo": "dodo dormir nuit sommeil fatigué bonne nuit", "fatigue": "fatigué épuisé crevé fondre",
    "pense": "pense réfléchir hmm question", "regard": "regard fixer yeux", "bof": "bof blasé pfff soupir",
    "malice": "malice coquin secret chut", "miam": "miam manger faim bouffe", "boire": "boire café thé verre santé",
    "malade": "malade atchoum rhume chaud froid", "coucou": "coucou salut bonjour bonsoir hello au revoir bye",
    "viens": "viens ici appeler", "court": "court courir cours vite fuir", "marche": "marche marcher promenade",
    "vole": "vole voler avion ailes", "danse": "danse danser", "musique": "musique chanter chante karaoké",
    "hourra": "hourra youpi yes victoire", "bravo": "bravo applaudir félicitations", "top": "top super ok génial pouce",
    "force": "force courage muscles go allez", "merci": "merci prière s'il te plaît", "pardon": "pardon désolé excuse",
    "cadeau": "cadeau pour toi donner offrir lettre", "caresse": "caresse tête gentil", "cache": "caché cache coucou espion regarde",
    "table": "table renverser lancer jeter", "crise": "crise rage tape", "affale": "affalé tombe chute rouler",
    "magie": "magie baguette étoile ange", "ouinon": "oui non d'accord", "boulot": "boulot travail ordi étudier",
    "chats": "chat chats miaou minou patte", "chiens": "chien chiens wouf", "ours": "ours nounours", "lapins": "lapin lapins",
    "oiseaux": "oiseau poussin pingouin canard", "mer": "mer poisson pieuvre crabe phoque", "foret": "renard hamster grenouille forêt",
    "zoo": "lion tigre gorille cheval cochon", "fantomes": "fantôme démon", "anniv": "anniversaire gâteau fête",
    "valentin": "valentin saint-valentin rose", "noel": "noël sapin cadeau", "nouvelan": "nouvel an bonne année",
    "halloween": "halloween citrouille", "ete": "été soleil plage feu d'artifice", "hiver": "hiver neige froid",
    "printemps": "printemps fleur fleurs", "automne": "automne feuilles", "pluie": "pluie pleut parapluie", "nuit": "nuit lune étoile",
    "sortie": "cinéma ciné camping bus sortie",
}

# Kana and ideographs drawn as faces' parts (not words).
SHAPE = set("ノﾉヽヾつっづツｼシゞゝヘへムメﾍﾑｰーﾒロﾛワヮωﾟ゜ｪェエｴ゛ﾞ皿益灬口田三彡乂人丶艸冂凵匚卄乙廿ㅂㅅㅇㅁㅠㅜ")
CJK = re.compile(r"[぀-ヿㇰ-ㇿｦ-ﾟ一-鿿㐀-䶿]")
BAD_CHARS = re.compile(r"[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿\U000E0000-\U000E007F]")


def has_emoji(s):
    for ch in s:
        cp = ord(ch)
        if cp >= 0x1F000 or 0x2600 <= cp <= 0x27BF and unicodedata.category(ch) == "So" and ch not in "☆★♡♥☀☁☂☃☕☺☻♪♫♬♩✧✦✩✪✫✬✭✮✯✰✿❀❁✾✽✼❤❥❣✉✎✐✌☝☞☜☚☛✋✊":
            return True
        if cp in (0xFE0F,):
            return True
    return False


def words(s):
    """Japanese/Latin words in it (a face drawn with kana is fine; a word is not)."""
    n = 0
    for ch in CJK.findall(s):
        if ch not in SHAPE:
            n += 1
    latin = re.findall(r"[A-Za-z]{3,}", s)
    latin = [w for w in latin if not re.fullmatch(r"[zZ]+|[wW]+|xD|[oO]+|[uU]+", w)]
    return n, latin


def is_word_char(ch):
    return (CJK.match(ch) and ch not in SHAPE) or has_emoji(ch) or ch in "\ufe0f\u200d!！?？ー〜~…" or ch.isspace()


def clean(k):
    k = html.unescape(k).strip()
    k = re.sub(r"\s+", " ", k)
    # words or emoji stuck before/after the face: dropped (the face stays)
    while k and (is_word_char(k[-1]) or (k[-1] in "ｯッ" and len(k) > 1 and is_word_char(k[-2]))):
        k = k[:-1]
    while k and is_word_char(k[0]):
        k = k[1:]
    return k.strip()


def graphemes(s):
    # Approximation: base char + following combining marks.
    out = []
    for ch in s:
        if out and unicodedata.combining(ch):
            out[-1] += ch
        else:
            out.append(ch)
    return out


def ok(k):
    if not k or BAD_CHARS.search(k) or has_emoji(k):
        return False
    g = graphemes(k)
    if len(g) < 3 or len(g) > 22 or len(k) > 40:
        return False
    if sum(1 for ch in k if unicodedata.combining(ch)) > 4:
        return False
    n, latin = words(k)
    if n >= 1 or latin:
        return False
    if not re.search(r"[(（ʕ༼꒰ᕦᕙ\[{|┃⊂ฅ]|ᐛ|ᐕ|ω|ᴥ|◕|・|･|•|ﾟ|°|\^", k):
        return False  # a face, or a character
    if re.search(r"凸|卍|🔪|⚔|💀|☠|┌∩┐|ｍ９|m9\(|ψ\(", k):
        return False
    if re.fullmatch(r"[\x20-\x7e]+", k) and not ascii_face(k):
        return False
    return True


def ascii_face(k):
    """A face made of plain keyboard signs, that no sentence would write by chance."""
    if re.search(r"(?![zZ]{2})[A-Za-z]{2}", k):
        return False  # a word in it (ok, db, mm…)
    inside = re.sub(r"[()\s]", "", k)
    if len(inside) < 3 or re.fullmatch(r"[?/._~-]+", inside):
        return False  # (??), (//), (__), ( o )…
    return "(" in k or "^" in k


# ── the way each one lives, from what it shows ──
RULES = [
    ("flip", r"┻|┳━┳|┬─┬|┬──┬|┸"),
    ("run", r"ε=|=3|≡|三|=+┌|┌\(.*\)┘|ᕕ.*ᕗ|ε===|⊂二|C=|┗\(.*\)┛|ﾍ\(.*\)ﾉ"),
    ("flop", r"_\(:3|」∠\)_|∠\)_|⊂\(_ _\)⊃|_\(\._\.\)_|ꒉ|_\(\s*_\s*\)|\(:3|ε:\)|_\(┐「ε:\)_"),
    ("kiss", r"\([^)]*[3з³ε][^)]*\)|ｃｈｕ|chu|ｽ[ﾞゞ]?ｷ"),
    ("hug", r"\(っ|\(つ|⊂\(|\)つ|\)っ|\)づ|づ\(|\(づ|ʕっ|ʕつ|⊂ʕ|c\(|ɔ\)"),
    ("sleep", r"[zZｚＺᶻ]{2,}|ᶻ|ᴗ˳ᴗ|∪｡∪|－ω－|-_-|_ _|ᵕ˳ᵕ|=_=|\(\s*-\s*[ωω_.]\s*-\s*\)"),
    ("cry", r"[;；]_[;；]|T[_▽дoωꇴ⌓]T|╥|ಥ|ᵕ̣̣|｡ﾟ|゜。|°°|ﾟ\(|ﾟ｡|ಥ|ㅠ|ㅜ|Ｔ[_＿]Ｔ|ｳﾜｧ|╯︵╰|ﾟ+\(|\(;"),
    ("rage", r"[╬ꐦ#＃]|ಠ|益|皿|⋋|`Д´|｀Д´|ò|Ò|ಠ益|`へ´|｀ヘ´|▼|ムカ|ꐦ"),
    ("peek", r"^[|┃│].*\)|\|[^|]*[ω・･]\)|┬┴┬|\|ω|\|д|\|ू|^\|"),
    ("bow", r"m\(_ _\)m|<\(_ _\)>|ｍ\(_ _\)ｍ|m\(__\)m|orz|_\(._.\)_|m\(\._\.\)m|ペコ|_\(\._\.\)_|\(_ _\)"),
    ("shrug", r"¯\\_|┐\(.*\)┌|ㄟ\(.*\)ㄏ|╮\(.*\)╭|ヽ\(\s*´ー｀\s*\)ノ|_\(ツ\)_"),
    ("flex", r"ᕦ|ᕤ|ᕙ|ᕗ|و\s*$|و✧|ง|ﻭ"),
    ("cheer", r"^[ヽ\\٩＼ヾ].*[ﾉノ/۶／]|\\\(.*\)/|٩\(.*\)۶|\(ﾉ.*\)ﾉ|\(ノ.*\)ノ|ヽ\(.*\)ﾉ|\\\(.*\)ﾉ"),
    ("wave", r"ﾉｼ|ノシ|[ﾉノ/]\s*[ﾞ゛]?\s*$|ﾉﾞ|ヾ\(|\)ﾉ$|\)ノ$|\)/$|\)ﾉ\s"),
    ("magic", r"⊃━|━☆|━★|━✧|∩[^)]*\)⊃|ﾟ\.\*･｡ﾟ|彡☆|━━☆"),
    ("love", r"[♡♥❤❣❥]|ε\(|♥"),
    ("dance", r"[♪♫♬♩]|┌\(|\)┐|~\(|\)~|〜\(|\)〜|ヽ\(.*\)ﾉ.*♪"),
    ("cat", r"ฅ|ΦωΦ|Φ_Φ|=\^|\^=|ﻌ|ฅ\^|\(=|=\)|ﾆｬ|ΦwΦ|ↀωↀ"),
    ("bear", r"ʕ|ʔ"),
    ("dog", r"ᴥ|U・|・U|▼・|・▼|∪・|・∪|ㅇㅅㅇ"),
    ("bunny", r"\(\\_/\)|/\)/\)|\(\\\(\\|∩∩|＼\(\\|ﾐ\*"),
    ("jolt", r"[ΣΣ∑]|°□°|ﾟдﾟ|ﾟДﾟ|ﾟoﾟ|O_O|o_O|O_o|⊙|◎_◎|!\?|！？|ﾟﾛﾟ|°ロ°"),
    ("chew", r"ڡ|ﾓｸﾞ|ﾓｸﾞﾓｸﾞ|ﾑｼｬ|〃∀〃|\(\s*´ڡ"),
    ("blush", r"[⁄〃灬]|//|＞＜|>_<|>///<|ﾉω\)|\*ノωノ"),
    ("think", r"[?？]|σ|へ\(|ʘ|ﾝ|・・|‥"),
    ("sparkle", r"[✧✦✨☆★⋆✩]"),
]
RULE_RE = [(n, re.compile(p)) for n, p in RULES]


def life_of(k, default):
    for n, r in RULE_RE:
        if r.search(k):
            return n
    return default


def main():
    d = os.path.join(SRC, "categories")
    seen = set()
    cats = []
    used = set()
    dropped = 0
    for group, cid, name, icon, hue, life, srcs in CATS:
        lst = []
        for s in srcs.split():
            p = os.path.join(d, s + ".json")
            if not os.path.exists(p):
                print("missing", s, file=sys.stderr)
                continue
            used.add(s)
            for raw in json.load(open(p, encoding="utf-8")):
                k = clean(raw)
                if not ok(k):
                    dropped += 1
                    continue
                if k in seen:
                    continue
                seen.add(k)
                lst.append(k)
        # shortest and most face-like first: the drawer shows the start first
        lst.sort(key=lambda k: (abs(len(graphemes(k)) - 8), len(k)))
        cats.append({"group": group, "id": cid, "name": name, "icon": icon, "h": hue, "life": life,
                     "words": WORDS.get(cid, ""), "list": [[k, life_of(k, life)] for k in lst]})
    total = sum(len(c["list"]) for c in cats)
    from collections import Counter
    lives = Counter(l for c in cats for _, l in c["list"])
    print(f"{total} kaomoji, {len(cats)} catégories, {dropped} écartés", file=sys.stderr)
    print(" ".join(f"{c['id']}:{len(c['list'])}" for c in cats), file=sys.stderr)
    print(dict(lives.most_common()), file=sys.stderr)
    unused = sorted(set(f[:-5] for f in os.listdir(d)) - used)
    print("non repris:", " ".join(unused), file=sys.stderr)
    os.makedirs(OUT, exist_ok=True)
    index = [{k: c[k] for k in ("id", "group", "name", "icon", "h", "life", "words")} | {"n": len(c["list"])} for c in cats]
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=0, separators=(",", ":"))
        f.write("\n")
    for c in cats:
        with open(os.path.join(OUT, c["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump(c["list"], f, ensure_ascii=False, separators=(",", ":"))
            f.write("\n")


main()
