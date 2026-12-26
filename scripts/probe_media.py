"""Local launcher for the shared media inspector."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'vercel-backend'))
from media_probe import main

if __name__ == '__main__':
    main()
