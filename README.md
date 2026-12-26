# Media Desk — Next.js Audio & Video Downloader

The web app runs the interface and API on the same origin. It uses Next.js Route Handlers to start a Python worker with `yt-dlp` and FFmpeg. The original Windows scripts remain available below.

## Run the web app

Install Node.js 20.9 or newer and Python 3.10 or newer. On Windows, the Python `py` launcher should be available. The Python requirements include a bundled FFmpeg fallback.

After installation, on Windows double-click **Media Desk.vbs** to start the app invisibly and open it in your browser. Double-click **Stop Media Desk.vbs** to stop the launcher. Startup logs are in `.media-desk.log`. Downloads run using windowless Python and FFmpeg processes on Windows.

For initial setup, from PowerShell in this folder:

```powershell
npm install
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Paste up to 10 supported links and select **Inspect links**. The app reads source metadata and displays the available video resolutions for each link. Select the desired resolutions or MP3 export bitrates, then choose **Download selected**. Completed files can be saved from the page. History is stored in the browser, and output files are stored on the server in `.downloads/`.

Select any combination of MP3 bitrates (128, 192, 256, or 320 kbps) and the MP4 resolutions reported by the source. Each link produces one file per selection. Up to three exports run concurrently per batch. Increasing audio bitrate does not improve the source quality. Some sites do not expose all format metadata, so available options may be incomplete.

For batches with multiple files, use **Download all as ZIP** to save them together. The server stores the ZIP alongside the individual files, so allow additional disk space.

The API uses the same address, for example `http://localhost:3000/api/download`. No separate frontend or backend port is required.

For a production build, run `npm run build` followed by `npm start`. Run `npm run typecheck` for TypeScript checks and `node scripts/smoke.mjs` after building for a local API smoke test. On Linux or macOS, create the environment with `python3 -m venv .venv` and install requirements with `.venv/bin/python -m pip install -r requirements.txt`. The app automatically uses `.venv` when present. Set `PYTHON_BIN` to override the Python executable.

This app is intended for local or trusted use. It requires a persistent Node.js server with Python, FFmpeg, and writable storage. Serverless hosts with short execution limits or ephemeral storage are unsuitable for this worker design. Download only content you have permission to save. Files remain in `.downloads/` until you remove them.

## Deploying the worker

Run one persistent Node.js instance with Python requirements installed and the `scripts/` directory present. Set `PYTHON_BIN` to the Python executable and `MEDIA_DATA_DIR` to a writable persistent directory. All requests for a job must see the same directory. Without that variable the app uses `.downloads/` under the working directory.

For a container deployment, build and run the included image on a host that supports long-running containers and persistent volumes.

```sh
docker build -t media-desk .
docker run --rm -p 3000:3000 -v media-desk-data:/data media-desk
```

The volume preserves job status and files across container restarts. Running jobs still stop if the container stops. Static hosting and short-lived serverless functions cannot reliably run these background workers. The included container is intended for trusted use.

### Deploy everything on Vercel

The root `vercel.json` defines a Next.js frontend and a FastAPI Python backend using Vercel Services. Both share the same deployment URL. Services are currently in beta.

1. Push this repository to your Git provider and import or redeploy it in Vercel from the repository root. Select the **Services** framework preset if prompted.
2. In the Vercel project, open **Storage**, create a **Private Blob** store, and connect it to the project for the environments you deploy to.
3. Redeploy after connecting the store. Remove the old `MEDIA_BACKEND_URL` variable if you previously configured it.
4. Open the deployment URL and inspect a link. The backend runs Python and FFmpeg in a Vercel Function, then saves completed exports and job records to Blob.

Vercel functions have execution, memory, and temporary disk limits. Inspection and export requests wait for the function to finish, so large batches or 4K exports can time out. Try fewer links or qualities if that happens. Blob storage and function usage may incur charges. Source websites can also refuse downloads. This setup has local tests with a simulated Blob store; a real Vercel deployment and Blob connection still need to be verified.

The original local Node/Python workflow and container option remain available. For a local test of the Vercel API, install `vercel-backend/requirements.txt` into your Python environment and run `python scripts/test_vercel_api.py`. That test uses a local silent clip and an in-memory Blob substitute.

## Original command-line tools

# Audio & Video Downloader

A simple Python-based downloader that lets you download audio as MP3 files or videos as MP4 files from supported URLs using [`yt-dlp`](https://github.com/yt-dlp/yt-dlp). A folder-selection dialog lets you choose where the downloaded files should be saved.

## Features

- **Audio downloader:** Downloads the best available audio and converts it to MP3 at 320 kbps.
- **Video downloader:** Downloads the best available video and audio streams and merges them into an MP4 file when supported.
- **Multiple URLs:** Enter multiple URLs, separated by commas or by entering each URL on its own line.
- **Choose a destination:** Select the output folder through a graphical folder picker.
- **Windows launchers:** Start either downloader using the included `.bat` files.

## Project Structure

```text
project/
├── audio.bat       # Launches the audio downloader
├── audio.py        # Downloads and converts audio to MP3
├── video.bat       # Launches the video downloader
├── video.py        # Downloads videos and saves them as MP4
└── README.md
```

## Requirements

- Windows (the included `.bat` launchers are intended for Windows)
- Python 3.9 or a compatible version supported by your installed `yt-dlp`
- `yt-dlp`
- FFmpeg available on your system `PATH` for audio conversion and for merging separate video and audio streams

Check that Python is available from Command Prompt:

```bat
py --version
```

Check whether FFmpeg is installed:

```bat
ffmpeg -version
```

If FFmpeg is missing, install it using a trusted source and make sure its executable is available on your system `PATH`.

## Installation

1. **Install Python** if it is not already installed. On Windows, enable the option to add Python to `PATH` if the installer offers it.
2. **Open Command Prompt** or PowerShell in the project directory.
3. **Install the Python dependency:**

   ```bat
   py -m pip install -U yt-dlp
   ```

4. **Install FFmpeg** and ensure that `ffmpeg` is available on your `PATH`.
5. Run one of the launchers described below.

## Usage

### Download audio as MP3

Double-click `audio.bat`, or run:

```bat
py audio.py
```

1. Paste an audio or video URL supported by `yt-dlp` at the `Audio URL:` prompt.
2. Enter additional URLs on new lines, or separate multiple URLs with commas.
3. Press **Enter on an empty line** when you have finished entering URLs.
4. Select the destination folder in the folder-selection dialog.
5. Wait for the downloads and MP3 conversion to finish.

The files are saved in the selected folder. The audio downloader requests the best available audio and converts it to MP3 at a configured quality of 320 kbps.

### Download video as MP4

Double-click `video.bat`, or run:

```bat
py video.py
```

1. Paste a video URL supported by `yt-dlp` at the `Video URL:` prompt.
2. Enter more URLs on separate lines, or separate multiple URLs with commas.
3. Press **Enter on an empty line** when you have finished entering URLs.
4. Select the destination folder in the folder-selection dialog.
5. Wait for the downloads and merging to finish.

The downloader requests the best available video and audio streams and sets the merged output container to MP4 when supported.

## How It Works

- **`audio.py`** uses `yt-dlp` to download audio, Tkinter to select a destination folder, and FFmpeg to extract and convert the audio to MP3.
- **`video.py`** uses `yt-dlp` to download video and audio streams and merge them into an MP4 container when supported.
- **`audio.bat`** launches `audio.py` using the Windows Python launcher.
- **`video.bat`** launches `video.py` using the Windows Python launcher.

## Troubleshooting

### `py` is not recognized

Install Python and ensure the Python launcher is available. You can also try running the script with:

```bat
python audio.py
```

or:

```bat
python video.py
```

### FFmpeg is missing or conversion fails

Install FFmpeg and ensure the directory containing `ffmpeg.exe` is on your system `PATH`. Reopen Command Prompt after changing `PATH`, then check `ffmpeg -version`.

### The folder dialog does not appear

Make sure you are running the script in a desktop session where Tkinter is available. Some minimal Python installations may not include Tkinter.

### A URL fails to download

- Confirm that the URL is correct and accessible.
- Update `yt-dlp` with `py -m pip install -U yt-dlp`.
- Some websites require additional configuration or may change their access methods.
- Check the error printed by `yt-dlp` for more specific information.

### The downloaded file is not MP4 or MP3 as expected

The audio script requires FFmpeg for conversion to MP3. The video script requests an MP4 output container, but the final container and available formats can depend on the source and the codecs supported by the downloaded streams and local FFmpeg installation.

## Notes and Responsible Use

- Download only content you own, have permission to download, or are otherwise legally allowed to save.
- Follow the source website's terms of service and respect copyright and other applicable laws.
- This project relies on `yt-dlp`; compatibility with individual websites can change over time.

## License

No license is specified in this repository. Add a `LICENSE` file if you intend to distribute the project and want to define how others may use it.
