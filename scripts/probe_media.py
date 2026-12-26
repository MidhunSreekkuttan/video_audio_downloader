"""Inspect source metadata without downloading media files."""
import windowless
from yt_options import runtime_options
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time


def main():
    directory = Path(sys.argv[1])
    status_file = directory / 'status.json'
    result = json.loads(status_file.read_text(encoding='utf-8'))
    urls = json.loads((directory / 'request.json').read_text(encoding='utf-8'))['urls']

    def save():
        temp = directory / 'status.tmp'
        temp.write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
        for attempt in range(10):
            try:
                os.replace(temp, status_file)
                return
            except PermissionError:
                if attempt == 9:
                    raise
                time.sleep(0.05)

    try:
        from yt_dlp import YoutubeDL
    except ImportError:
        result.update(status='failed', error='Install the Python requirements first.')
        save()
        return
    result['status'] = 'running'
    save()
    for url in urls:
        item = {'url': url, 'qualities': {'audio': [], 'video': []}}
        try:
            with YoutubeDL({'quiet': True, 'no_warnings': True, 'noplaylist': True,
                            'skip_download': True, 'socket_timeout': 20, **runtime_options()}) as downloader:
                info = downloader.extract_info(url, download=False)
            if not info or info.get('_type') in ('playlist', 'multi_video'):
                raise RuntimeError('Submit a link to a single media item.')
            formats = info.get('formats') or [info]
            heights = sorted({int(f['height']) for f in formats if f.get('height')
                              and f.get('vcodec') != 'none'}, reverse=True)
            has_audio = any(f.get('acodec') not in (None, 'none') for f in formats)
            rates = [f['abr'] for f in formats if isinstance(f.get('abr'), (int, float))]
            # Direct file links sometimes omit codec and resolution metadata.
            if not heights or not has_audio:
                direct = info.get('url')
                if direct and str(direct).startswith(('http://', 'https://')):
                    ffmpeg = shutil.which('ffmpeg')
                    if not ffmpeg:
                        import imageio_ffmpeg
                        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
                    probe = subprocess.run([ffmpeg, '-hide_banner', '-i', direct],
                                           capture_output=True, text=True, encoding='utf-8',
                                           errors='replace', timeout=25).stderr
                    dimensions = re.search(r'Video:.*?\b(\d{2,5})x(\d{2,5})\b', probe)
                    if not heights and dimensions:
                        heights = [int(dimensions.group(2))]
                    has_audio = has_audio or 'Audio:' in probe
            item.update(title=info.get('title'), duration=info.get('duration'),
                        qualities={'audio': [128, 192, 256, 320] if has_audio else [], 'video': heights},
                        audioBitrate=round(max(rates)) if rates else None)
        except Exception as exc:
            item['error'] = str(exc)
        result['items'].append(item)
        save()
    result['status'] = 'completed'
    save()


if __name__ == '__main__':
    main()
