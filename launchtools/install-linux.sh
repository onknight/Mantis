#!/usr/bin/env bash

# Ensure correct local path.
SCRIPT_DIR=$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )
cd "$SCRIPT_DIR"

# Accidental run prevention
if [ -d "Mantis" ]; then
    echo "Mantis already exists in this directory. Please remove it before installing."
    exit 1
fi
if [ -f "SwarmUI.sln" ]; then
    echo "Mantis already exists in this directory. Please remove it before installing."
    exit 1
fi

# Download Mantis
git clone https://github.com/onknight/Mantis
cd Mantis

# install dotnet
# Note: manual installers that want to avoid home dir, you can change the path below to "$PWD/.dotnet"
./launchtools/linux-dotnet-install.sh "$HOME/.dotnet"

# Launch
./launch-linux.sh "$@"
