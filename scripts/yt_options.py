"""Shared yt-dlp runtime options for inspection and downloads."""
import shutil


def runtime_options():
    runtimes = {}
    for name in ('deno', 'node'):
        executable = shutil.which(name)
        if executable:
            runtimes[name] = {'path': executable}
    return {'js_runtimes': runtimes} if runtimes else {}
