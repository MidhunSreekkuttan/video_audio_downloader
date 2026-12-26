"""Process a single web download job. Invoked by the Next.js server."""
import json
import os
from pathlib import Path
import shutil
import sys
import time


def main():
    directory = Path(sys.argv[1])
    status_file = directory / 'status.json'
    job = json.loads(status_file.read_text(encoding='utf-8'))
    urls = json.loads((directory / 'request.json').read_text(encoding='utf-8'))['urls']
    output = directory / 'files'

    def save():
        temp = directory / 'status.tmp'
        temp.write_text(json.dumps(job, ensure_ascii=False), encoding='utf-8')
        os.replace(temp, status_file)

    try:
        from yt_dlp import YoutubeDL
    except ImportError:
        job.update(status='failed', error='Install Python dependencies with pip install -r requirements.txt.')
        save()
        return

    errors = []
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        try:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        except (ImportError, RuntimeError):
            pass
    job['status'] = 'running'
    save()
    for index, url in enumerate(urls):
        job.update(current=index + 1, progress=round(index / len(urls) * 100), title='')
        save()
        last_update = 0.0

        def progress(data):
            nonlocal last_update
            now = time.monotonic()
            if now - last_update < 0.4 and data.get('status') != 'finished':
                return
            last_update = now
            info = data.get('info_dict') or {}
            total = data.get('total_bytes') or data.get('total_bytes_estimate') or 0
            fraction = min(1, (data.get('downloaded_bytes') or 0) / total) if total else 0
            job['title'] = info.get('title', '')
            job['progress'] = min(99, round((index + fraction) / len(urls) * 100))
            save()

        options = {
            'outtmpl': str(output / f'{index + 1:02d} - %(title).160B.%(ext)s'),
            'noplaylist': True, 'quiet': True, 'no_warnings': True,
            'windowsfilenames': True, 'progress_hooks': [progress],
        }
        if ffmpeg:
            options['ffmpeg_location'] = ffmpeg
        if job['mode'] == 'audio':
            options.update(format='bestaudio/best', postprocessors=[{
                'key': 'FFmpegExtractAudio', 'preferredcodec': 'mp3', 'preferredquality': '320'
            }])
        else:
            options.update(format='bv*+ba/b', merge_output_format='mp4', postprocessors=[{
                'key': 'FFmpegVideoConvertor', 'preferedformat': 'mp4'
            }])
        try:
            with YoutubeDL(options) as downloader:
                downloader.download([url])
        except Exception as exc:
            errors.append(f'URL {index + 1}: {exc}')
        job['files'] = sorted(p.name for p in output.iterdir() if p.is_file() and p.suffix.lower() in ('.mp3', '.mp4'))
        save()

    job.update(status='completed' if job['files'] else 'failed', progress=100)
    if errors:
        job['error'] = '\n'.join(errors)
    elif not job['files']:
        job['error'] = 'No output files were produced. Check FFmpeg and the source format.'
    save()


if __name__ == '__main__':
    main()
