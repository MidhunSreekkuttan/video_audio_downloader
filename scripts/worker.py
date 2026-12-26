"""Run a batch of audio and video exports for the Next.js app."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import threading
import time
import zipfile
from yt_options import runtime_options
from concurrent.futures import ThreadPoolExecutor, as_completed

# Windowless Python has no console streams. Keep child tools windowless too.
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


def main():
    directory = Path(sys.argv[1])
    status_file = directory / 'status.json'
    job = json.loads(status_file.read_text(encoding='utf-8'))
    request = json.loads((directory / 'request.json').read_text(encoding='utf-8'))
    urls = request['urls']
    output = directory / 'files'
    lock = threading.Lock()

    def save():
        temp = directory / 'status.tmp'
        temp.write_text(json.dumps(job, ensure_ascii=False), encoding='utf-8')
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
        ffmpeg = shutil.which('ffmpeg')
        if not ffmpeg:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError) as exc:
        job.update(status='failed', error=f'Install Python requirements and FFmpeg. {exc}')
        save()
        return

    qualities = job.get('qualities') or {
        'audio': [320] if job['mode'] == 'audio' else [],
        'video': [1080] if job['mode'] == 'video' else []
    }
    selections = request.get('selections') or [qualities] * len(urls)
    tasks = [(i, url, mode, quality) for mode in ('video', 'audio')
             for i, url in enumerate(urls) for quality in selections[i][mode]]
    fractions = [0.0] * len(tasks)
    errors = []
    video_sources = {}
    audio_sources = {}
    audio_locks = [threading.Lock() for _ in urls]
    job['status'] = 'running'
    save()

    def export(task_number, task):
        index, url, mode, quality = task
        work = directory / 'work' / str(task_number)
        work.mkdir(parents=True, exist_ok=True)
        last_update = 0.0

        def progress(data):
            nonlocal last_update
            now = time.monotonic()
            if now - last_update < 0.5 and data.get('status') != 'finished':
                return
            last_update = now
            total = data.get('total_bytes') or data.get('total_bytes_estimate') or 0
            fraction = min(1, (data.get('downloaded_bytes') or 0) / total) if total else 0
            with lock:
                fractions[task_number] = max(fractions[task_number], fraction * 0.9)
                job['title'] = (data.get('info_dict') or {}).get('title', '')
                job['progress'] = min(99, round(sum(fractions) / len(tasks) * 100))
                save()

        options = {
            'outtmpl': str(work / '%(title).120B.%(ext)s'),
            'noplaylist': True, 'quiet': True, 'no_warnings': True,
            'windowsfilenames': True, 'progress_hooks': [progress],
            'ffmpeg_location': ffmpeg,
            **runtime_options(),
        }
        if mode == 'video':
            options.update({
                'format': f'bv[height<={quality}]+ba/b[height<={quality}]/b[height<=?{quality}]',
                'merge_output_format': 'mp4',
                'postprocessors': [{'key': 'FFmpegVideoConvertor', 'preferedformat': 'mp4'}],
            })
        try:
            if mode == 'audio':
                # Reuse a successful video download when available. This avoids
                # requesting a separate audio stream that may have expired.
                with audio_locks[index]:
                    if index in video_sources:
                        source, source_name = video_sources[index][1:]
                    elif index in audio_sources:
                        source, source_name = audio_sources[index]
                    else:
                        cache = directory / 'audio-cache' / str(index)
                        cache.mkdir(parents=True, exist_ok=True)
                        audio_options = {**options, 'outtmpl': str(cache / '%(title).120B.%(ext)s'),
                                         'format': 'bestaudio/best'}
                        try:
                            with YoutubeDL(audio_options) as downloader:
                                info = downloader.extract_info(url, download=True)
                        except Exception as exc:
                            message = str(exc).lower()
                            if not any(reason in message for reason in ('403', 'requested format is not available')):
                                raise
                            # Accept any advertised format containing audio,
                            # including combined video/audio streams.
                            audio_options['format'] = 'best*[acodec!=none]'
                            with YoutubeDL(audio_options) as downloader:
                                info = downloader.extract_info(url, download=True)
                        if not info:
                            raise RuntimeError('No audio source was found.')
                        candidates = [p for p in cache.iterdir() if p.is_file() and
                                      p.suffix not in ('.part', '.ytdl', '.temp')]
                        if not candidates:
                            raise RuntimeError('No audio source file was produced.')
                        source = max(candidates, key=lambda p: p.stat().st_size)
                        source_name = source.stem
                        audio_sources[index] = (source, source_name)
            else:
                with YoutubeDL(options) as downloader:
                    info = downloader.extract_info(url, download=True)
                if not info:
                    raise RuntimeError('No media was found.')
                candidates = [p for p in work.iterdir() if p.is_file() and p.suffix.lower() == '.mp4']
                if not candidates:
                    raise RuntimeError('No output file was produced.')
                source = max(candidates, key=lambda p: p.stat().st_size)
                source_name = source.stem
            if mode == 'video':
                probe = subprocess.run([ffmpeg, '-hide_banner', '-i', str(source)], capture_output=True,
                                       text=True, encoding='utf-8', errors='replace')
                dimensions = re.search(r'Video:.*?\b(\d{2,5})x(\d{2,5})\b', probe.stderr)
                if not dimensions:
                    raise RuntimeError('Could not determine the video resolution.')
                height = int(dimensions.group(2))
                if height > quality:
                    scaled = work / 'scaled-output.mp4'
                    subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source),
                                    '-vf', f'scale=-2:{quality}', '-codec:v', 'libx264', '-codec:a', 'aac',
                                    str(scaled)], check=True, capture_output=True)
                    source = scaled
                    height = quality
                label = f'video-{height}p'
            else:
                label = f'audio-{quality}k'
            destination = output / f'{index + 1:02d} - {mode}-{quality} - {label} - {source_name}.{ "mp3" if mode == "audio" else "mp4"}'
            if mode == 'audio':
                subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-y', '-i', str(source),
                                '-vn', '-codec:a', 'libmp3lame', '-b:a', f'{quality}k', str(destination)],
                               check=True, capture_output=True)
            else:
                shutil.move(str(source), destination)
            with lock:
                job['files'].append(destination.name)
                if mode == 'video' and (index not in video_sources or height > video_sources[index][0]):
                    video_sources[index] = (height, destination, source_name)
        except Exception as exc:
            with lock:
                errors.append(f'Link {index + 1} · {mode} {quality}: {exc}')
        finally:
            shutil.rmtree(work, ignore_errors=True)
            with lock:
                fractions[task_number] = 1
                job['current'] += 1
                job['progress'] = min(99, round(sum(fractions) / len(tasks) * 100))
                save()

    with ThreadPoolExecutor(max_workers=3) as pool:
        for mode in ('video', 'audio'):
            futures = [pool.submit(export, n, task) for n, task in enumerate(tasks) if task[2] == mode]
            for future in as_completed(futures):
                future.result()
    shutil.rmtree(directory / 'audio-cache', ignore_errors=True)
    if len(job['files']) > 1:
        try:
            with zipfile.ZipFile(directory / 'bundle.zip', 'w', compression=zipfile.ZIP_STORED) as bundle:
                for name in job['files']:
                    bundle.write(output / name, arcname=name)
            job['bundle'] = True
        except OSError as exc:
            errors.append(f'Could not create ZIP: {exc}')
            (directory / 'bundle.zip').unlink(missing_ok=True)
    job.update(status=('partial' if errors else 'completed') if job['files'] else 'failed', progress=100)
    if errors:
        job['error'] = '\n'.join(errors)
    save()


if __name__ == '__main__':
    main()
