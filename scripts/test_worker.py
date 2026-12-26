"""Exercise 403 fallback using a local silent test clip and a fake downloader."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

import imageio_ffmpeg
import worker


class WorkerTests(unittest.TestCase):
    def test_audio_fallback_and_video_reuse(self):
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            clip = root / 'sample.mp4'
            subprocess.run([ffmpeg, '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
                            '-i', 'color=c=purple:s=64x64:d=1', '-f', 'lavfi', '-i',
                            'anullsrc=r=44100:cl=mono', '-shortest', '-c:v', 'libx264',
                            '-c:a', 'aac', '-y', str(clip)], check=True)
            for with_video, failure in ((False, 'HTTP Error 403: Forbidden'),
                                        (False, 'Requested format is not available'),
                                        (True, 'Requested format is not available')):
                calls = []

                class FakeDownloader:
                    def __init__(self, options):
                        self.options = options

                    def __enter__(self):
                        return self

                    def __exit__(self, *args):
                        return False

                    def extract_info(self, url, download):
                        fmt = self.options['format']
                        calls.append(fmt)
                        if fmt == 'bestaudio/best':
                            raise RuntimeError(failure)
                        target = Path(self.options['outtmpl'].replace('%(title).120B', 'sample').replace('%(ext)s', 'mp4'))
                        shutil.copyfile(clip, target)
                        return {'title': 'sample'}

                directory = root / (str(with_video) + str(len(failure)))
                (directory / 'files').mkdir(parents=True)
                qualities = {'audio': [128, 320], 'video': [64] if with_video else []}
                (directory / 'status.json').write_text(json.dumps({
                    'id': 'test', 'status': 'queued', 'mode': 'both' if with_video else 'audio',
                    'qualities': qualities, 'current': 0, 'progress': 0, 'files': []
                }), encoding='utf-8')
                (directory / 'request.json').write_text(json.dumps({'urls': ['https://example.com/test']}), encoding='utf-8')
                with patch.dict(sys.modules, {'yt_dlp': types.SimpleNamespace(YoutubeDL=FakeDownloader)}), \
                     patch.object(sys, 'argv', ['worker.py', str(directory)]):
                    worker.main()
                result = json.loads((directory / 'status.json').read_text(encoding='utf-8'))
                self.assertEqual(result['status'], 'completed', result)
                self.assertNotIn('error', result)
                self.assertEqual(len(result['files']), 3 if with_video else 2)
                if with_video:
                    self.assertNotIn('bestaudio/best', calls)
                else:
                    self.assertEqual(calls.count('bestaudio/best'), 1)
                    self.assertIn('best*[acodec!=none]', calls)


if __name__ == '__main__':
    unittest.main()
