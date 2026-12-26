"""Keep subprocesses windowless when a worker runs on Windows."""
import os
import subprocess
import sys

if os.name == 'nt':
    if sys.stdout is None:
        sys.stdout = open(os.devnull, 'w', encoding='utf-8')
    if sys.stderr is None:
        sys.stderr = open(os.devnull, 'w', encoding='utf-8')
    original_popen = subprocess.Popen

    class WindowlessPopen(original_popen):
        def __init__(self, *args, **kwargs):
            kwargs['creationflags'] = kwargs.get('creationflags', 0) | subprocess.CREATE_NO_WINDOW
            super().__init__(*args, **kwargs)

    subprocess.Popen = WindowlessPopen
