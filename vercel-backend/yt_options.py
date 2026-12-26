"""Shared yt-dlp runtime options for inspection and downloads."""
import shutil
from functools import lru_cache
from importlib.metadata import distribution, PackageNotFoundError


@lru_cache(maxsize=1)
def runtime_options():
    runtimes = {}
    for name in ('deno', 'node'):
        executable = shutil.which(name)
        if executable:
            runtimes[name] = {'path': executable}
    if 'node' not in runtimes:
        try:
            wheel = distribution('nodejs-wheel-binaries')
            for entry in wheel.files or ():
                if entry.name in ('node', 'node.exe'):
                    executable = wheel.locate_file(entry)
                    if executable.is_file():
                        runtimes['node'] = {'path': str(executable)}
                        break
        except PackageNotFoundError:
            pass
    return {'js_runtimes': runtimes} if runtimes else {}
