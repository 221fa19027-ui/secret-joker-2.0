"""Extract the card faces from the public-domain deck archive downloaded from GitHub."""
from pathlib import Path
from zipfile import ZipFile

root = Path(__file__).resolve().parent
out = root / "assets" / "cards"
out.mkdir(parents=True, exist_ok=True)
ranks = ["ace", *map(str, range(2, 11)), "jack", "queen", "king"]
suits = ["spades", "hearts", "diamonds", "clubs"]
prefix = "Public-Domain-and-CC0-Playing-Cards-main/svg cards/card fronts/"
with ZipFile(root / "card-deck.zip") as archive:
    for suit in suits:
        for number, rank in enumerate(ranks, 1):
            data = archive.read(f"{prefix}{suit}/{rank} of {suit}.svg")
            (out / f"{suit}-{number}.svg").write_bytes(data)
    (out / "joker.svg").write_bytes(archive.read(f"{prefix}jokers/red joker.svg"))
    (out / "LICENSE.txt").write_bytes(archive.read("Public-Domain-and-CC0-Playing-Cards-main/LICENSE"))
print("Extracted 52 card faces.")
