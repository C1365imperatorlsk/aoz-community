from pathlib import Path
import sys

pack = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(pack.parent / "tr"))
from verify_pack import verify

verify(pack)
