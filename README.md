<p align="center">
  <img src="https://github.com/onknight/Mantis/raw/master/LOGO.jpg" alt="Mantis Logo" width="600" />
</p>

<p align="center">
  <a href="https://buymeacoffee.com/onknightstudios"><img src="https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy me a coffee" /></a>
</p>

# Mantis (Forked From SwarmUI)

AI Artist, Hobbyist Coder & Disability Advocate 🎨💻 | Offline-first apps, home servers & digital art 🏠 | ☕ buymeacoffee.com/onknightstudios

## Why I Built Mantis

I love SwarmUI, but there were a few friction points in my day-to-day workflow that I wanted to solve directly inside the UI. I got tired of constantly jumping out to a separate file editor, and I wanted a built-in model browser where I could actually find and download models without leaving the app—so I built those right in. I also stripped out the features and clutter I didn't use to create something more **slimmed down, compact, and fierce**.

Mantis runs completely isolated from any existing legacy SwarmUI installation, so you can experiment, tweak, and generate without risking your stable setup.

## User Manual

New to Mantis? The **[Mantis 2.0 User Manual](Mantis-Manual.md)** explains every tab and button, with pictures.

## Screenshots

### Start / Splash Screen
![Start Splash Screen](https://github.com/onknight/Mantis/raw/master/start%20Splash%20Screen.jpg)

### Generate
![Mantis Generate](https://github.com/onknight/Mantis/raw/master/Mantis.Generated%20.png)

### Edit
![Mantis Edit](https://github.com/onknight/Mantis/raw/master/Mantis%20Edit%20.png)

### Finished Output
![Finished](https://github.com/onknight/Mantis/raw/master/Finished.png)

### Utilities & Civitai Browser
![Utilities](https://github.com/onknight/Mantis/raw/master/Utilities.png)

### Server Info
![Server](https://github.com/onknight/Mantis/raw/master/Server.png)

### User Settings
![User Settings](https://github.com/onknight/Mantis/raw/master/user.png)

# Installing on Windows

- Download [the install-windows.bat file](https://raw.githubusercontent.com/onknight/Mantis/master/launchtools/install-windows.bat) (right-click the link and choose "Save link as"), put it in the folder you want Mantis in (not Program Files), and double-click it.
- It will download Mantis, then open the Mantis Installer in your browser.
- Follow the install instructions on the page.
- After you submit, be patient—some of the install processing takes a few minutes (downloading models, etc.).
- See the [Basic Usage Guide](/docs/Basic%20Usage.md) to go from there.

# Mantis (Forked From SwarmUI)

## Why I Built Mantis

I love SwarmUI, but there were a few friction points in my day-to-day workflow that I wanted to solve directly inside the UI. I got tired of constantly jumping out to a separate file editor, and I wanted a built-in model browser where I could actually find and download models without leaving the app—so I built those right in. I also stripped out the features and clutter I didn't use to create something more **slimmed down, compact, and fierce**.

Mantis runs completely isolated from any existing legacy SwarmUI installation, so you can experiment, tweak, and generate without risking your stable setup.

# Alternate Manual Windows Install

- Install git from https://git-scm.com/download/win
- Current version targets .NET 8, but a future version will target .NET 10, so install both:
  - Install DotNET 8 SDK from https://dotnet.microsoft.com/en-us/download/dotnet/8.0 (Make sure to get the SDK x64 for Windows)
  - Install DotNET 10 SDK from https://dotnet.microsoft.com/en-us/download/dotnet/10.0 (Make sure to get the SDK x64 for Windows)
- Open a terminal to the folder you want Mantis in and run `git clone https://github.com/onknight/Mantis`
- Open the folder and run `launch-windows.bat`

# Installing on Linux

### Prereqs

- Install `git` and `python3` via your OS package manager if they are not already installed (make sure to include `pip` and `venv` on distros that do not include them in python directly)
  - For example, on some Ubuntu (desktop) versions, `sudo apt install git python3-pip python3-venv`, or you may need <https://launchpad.net/~deadsnakes/+archive/ubuntu/ppa>
  - For Debian or Ubuntu Server, `sudo apt install git python3-full`
  - You'll want Python 3.11 or 3.12. Things should also work fine with 3.10. 3.13 might work. Do not use 3.14 or later.
  - Make sure `python3.11 -m pip --version` returns a valid package

### Linux Easy Install

- Download [the install-linux.sh file](https://raw.githubusercontent.com/onknight/Mantis/master/launchtools/install-linux.sh), store it somewhere you want to install at, and run it
  - If you like terminals, you can open a terminal to the folder and run the following commands:
    - `wget https://raw.githubusercontent.com/onknight/Mantis/master/launchtools/install-linux.sh -O install-linux.sh`
    - `chmod +x install-linux.sh`
- Run the `./install-linux.sh` script, it will install everything for you and eventually open the webpage in your browser.
- Follow the install instructions on-page.
- See the [Basic Usage Guide](/docs/Basic%20Usage.md) to go from there.
- If you want to use Desktop app mode, it is not tested for Linux, but you probably need to install WPE Webkit: <https://wpewebkit.org/about/get-wpe.html#install-it-from-your-linux-distribution>

### Linux Manual Install

- Run shell commands:
  - `git clone https://github.com/onknight/Mantis`
  - `cd Mantis`
- Current version targets .NET 8, but a future version will target .NET 10, so install both:
  - You can run shell command `./launchtools/linux-dotnet-install.sh`, or separately follow the instructions at:
    - <https://dotnet.microsoft.com/en-us/download/dotnet/8.0> and also <https://dotnet.microsoft.com/en-us/download/dotnet/10.0> (you need `dotnet-sdk-8.0`/`dotnet-sdk-10.0`, as that includes all relevant sub-packages)
- Open a shell terminal and `cd` to a directory you want to install into
- To launch, in the shell run:
  - `./launch-linux.sh`
  - or if running on a headless server, `./launch-linux.sh --launch_mode none --host 0.0.0.0` and/or swap host for [cloudflared](/docs/Advanced%20Usage.md)
- Open `http://localhost:7801/Install` (if it doesn't launch itself)
- Follow the install instructions on-page.

### Linux Install Notes

- You can at any time in the future run the `launch-linux.sh` script to re-launch Mantis.
- If the page doesn't open itself, you can manually open `http://localhost:7801`

(TODO): Maybe outlink a dedicated document with per-distro details and whatever. Maybe also make a one-click installer for Linux? Can we remove the global python install prereq?

# Installing on Mac

> **Note**: You can only run Mantis on Mac computers with M-Series Apple silicon processors (eg M1, M2, ...).

- Open Terminal.
- Ensure your `brew` packages are updated with `brew update`.
- Verify your `brew` installation with `brew doctor`. You should not see any error in the command output.
- Install .NET for macOS: `brew install dotnet`.
- If you don't have Python, install it: `brew install python@3.11` and `brew install virtualenv`
  - Python 3.11, 3.12, 3.10 are all fine. 3.13 might work. Do not use 3.14 or later.
- Change the directory (`cd`) to the folder where you want to install Mantis.
- Clone the Mantis GitHub repository: `git clone https://github.com/onknight/Mantis`.
- `cd Mantis` and run the installation script: `./launch-macos.sh`.
- Wait for the web browser to open, and follow the install instructions on-page.
- See the [Basic Usage Guide](/docs/Basic%20Usage.md) to go from there.

# Installing With Docker

See [Docs/Docker.md](/docs/Docker.md) for detailed instructions on using Mantis in Docker.

# Documentation

See [the documentation folder](/docs/README.md).

# Motivations

Mantis is a custom fork of **SwarmUI** designed to offer a streamlined, tailored local AI workflow—including isolated operation from legacy SwarmUI installs, simplified Civitai browsing/utilities, and direct memory management controls—while retaining SwarmUI's core power.

The original "Swarm" name is in reference to the key function of the upstream UI: enabling a 'swarm' of GPUs to all generate images for the same user at once (especially for large grid generations).

See [the motivations document](/docs/Motivations.md) for the upstream motivations on technical choices.

# Legal

This project (forked from SwarmUI):
- embeds a copy of [7-zip](https://7-zip.org/download.html) (LGPL).
- has the ability to auto-install [ComfyUI](https://github.com/comfyanonymous/ComfyUI) (GPL).
- has the option to use as a backend [AUTOMATIC1111/stable-diffusion-webui](https://github.com/AUTOMATIC1111/stable-diffusion-webui) (AGPL).
- can automatically install [christophschuhmann/improved-aesthetic-predictor](https://github.com/christophschuhmann/improved-aesthetic-predictor) (Apache2) and [yuvalkirstain/PickScore](https://github.com/yuvalkirstain/PickScore) (MIT).
- can automatically install [git-for-windows](https://git-scm.com/download/win) (GPLv2).
- can automatically install MIT/BSD/Apache2/PythonSoftwareFoundation pip packages: [spandrel](https://pypi.org/project/spandrel/), [dill](https://pypi.org/project/dill/), [imageio-ffmpeg](https://pypi.org/project/imageio-ffmpeg/), [opencv-python-headless](https://pypi.org/project/opencv-python-headless/), [matplotlib](https://pypi.org/project/matplotlib/), [rembg](https://pypi.org/project/rembg/), [kornia](https://pypi.org/project/kornia/), [Cython](https://pypi.org/project/Cython/)
