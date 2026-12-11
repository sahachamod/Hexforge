#!/usr/bin/env bash
set -euo pipefail

# ─────────────────────────────────────────────────────────────
#  HexForge — Linux Installer
#  One-line install:
#    curl -fsSL https://raw.githubusercontent.com/sahachamod/Hexforge/main/install.sh | bash
# ─────────────────────────────────────────────────────────────

REPO="sahachamod/Hexforge"
APP_NAME="hexforge"
INSTALL_DIR="/opt/hexforge"
BIN_LINK="/usr/local/bin/hexforge"
DESKTOP_FILE="/usr/share/applications/hexforge.desktop"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
PURPLE='\033[0;35m'
NC='\033[0m'
BOLD='\033[1m'

print_banner() {
    echo -e "${CYAN}"
    cat << 'BANNER'

    ██╗  ██╗███████╗██╗  ██╗███████╗ ██████╗ ██████╗  ██████╗ ███████╗
    ██║  ██║██╔════╝╚██╗██╔╝██╔════╝██╔═══██╗██╔══██╗██╔════╝ ██╔════╝
    ███████║█████╗   ╚███╔╝ █████╗  ██║   ██║██████╔╝██║  ███╗█████╗
    ██╔══██║██╔══╝   ██╔██╗ ██╔══╝  ██║   ██║██╔══██╗██║   ██║██╔══╝
    ██║  ██║███████╗██╔╝ ██╗██║     ╚██████╔╝██║  ██║╚██████╔╝███████╗
    ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝

BANNER
    echo -e "${NC}"
    echo -e "${PURPLE}    Web Application Penetration Testing Suite${NC}"
    echo -e "${PURPLE}    ─────────────────────────────────────────${NC}"
    echo ""
}

log()   { echo -e "${GREEN}[✓]${NC} $1"; }
warn()  { echo -e "${YELLOW}[!]${NC} $1"; }
err()   { echo -e "${RED}[✗]${NC} $1"; }
info()  { echo -e "${CYAN}[→]${NC} $1"; }

check_root() {
    if [[ $EUID -ne 0 ]]; then
        err "This installer requires root privileges."
        echo -e "    Run with: ${BOLD}sudo bash install.sh${NC}"
        exit 1
    fi
}

detect_distro() {
    if [ -f /etc/os-release ]; then
        . /etc/os-release
        DISTRO=$ID
        DISTRO_FAMILY=$ID_LIKE
    elif [ -f /etc/arch-release ]; then
        DISTRO="arch"
        DISTRO_FAMILY="arch"
    elif [ -f /etc/debian_version ]; then
        DISTRO="debian"
        DISTRO_FAMILY="debian"
    elif [ -f /etc/redhat-release ]; then
        DISTRO="rhel"
        DISTRO_FAMILY="rhel fedora"
    else
        DISTRO="unknown"
        DISTRO_FAMILY=""
    fi
    info "Detected: ${BOLD}$DISTRO${NC}"
}

install_dependencies() {
    info "Installing dependencies..."

    if command -v pacman &>/dev/null; then
        pacman -Sy --noconfirm --needed nodejs npm git base-devel
    elif command -v apt-get &>/dev/null; then
        apt-get update -qq
        apt-get install -y -qq nodejs npm git build-essential libgtk-3-dev libnotify-dev \
            libnss3 libxss1 libxtst6 xdg-utils libatspi2.0-0 libdrm2 libgbm1 libxcb-dri3-0
    elif command -v dnf &>/dev/null; then
        dnf install -y nodejs npm git gcc gcc-c++ make gtk3-devel libnotify-devel \
            nss libXScrnSaver libXtst xdg-utils at-spi2-core libdrm mesa-libgbm
    elif command -v zypper &>/dev/null; then
        zypper install -y nodejs npm git gcc gcc-c++ make gtk3-devel libnotify-devel
    else
        warn "Unknown package manager. Please install Node.js 20+, npm, and git manually."
    fi

    # Check Node.js version
    if command -v node &>/dev/null; then
        NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
        if [ "$NODE_VER" -lt 20 ]; then
            warn "Node.js $NODE_VER found, but 20+ is required."
            info "Installing Node.js 20 via NodeSource..."
            if command -v apt-get &>/dev/null; then
                curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
                apt-get install -y nodejs
            elif command -v dnf &>/dev/null; then
                curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
                dnf install -y nodejs
            else
                err "Please install Node.js 20+ manually: https://nodejs.org"
                exit 1
            fi
        fi
        log "Node.js $(node -v)"
    else
        err "Node.js not found after install. Please install manually."
        exit 1
    fi
}

install_from_source() {
    info "Cloning HexForge..."
    local tmp_dir
    tmp_dir=$(mktemp -d)
    git clone --depth 1 "https://github.com/$REPO.git" "$tmp_dir/hexforge" 2>&1 | tail -1

    info "Installing npm dependencies..."
    cd "$tmp_dir/hexforge"
    npm install --ignore-scripts 2>&1 | tail -3
    npx --yes electron-rebuild 2>&1 | tail -3 || true

    info "Building application..."
    npm run build 2>&1 | tail -5

    info "Packaging for Linux..."
    npm run package:linux 2>&1 | tail -10

    # Find the built AppImage or unpacked directory
    local app_archive
    app_archive=$(find dist/ -name "*.AppImage" -o -name "*.deb" 2>/dev/null | head -1)

    if [ -n "$app_archive" ] && [[ "$app_archive" == *.AppImage ]]; then
        install_appimage "$app_archive"
    elif [ -n "$app_archive" ] && [[ "$app_archive" == *.deb ]]; then
        install_deb "$app_archive"
    else
        install_unpacked "$tmp_dir/hexforge"
    fi

    rm -rf "$tmp_dir"
}

install_appimage() {
    local appimage=$1
    info "Installing AppImage..."
    mkdir -p "$INSTALL_DIR"
    cp "$appimage" "$INSTALL_DIR/HexForge.AppImage"
    chmod +x "$INSTALL_DIR/HexForge.AppImage"
    ln -sf "$INSTALL_DIR/HexForge.AppImage" "$BIN_LINK"
    log "AppImage installed to $INSTALL_DIR"
}

install_deb() {
    local deb=$1
    info "Installing .deb package..."
    dpkg -i "$deb" || apt-get install -f -y
    log "Debian package installed"
}

install_unpacked() {
    local source_dir=$1
    info "Installing from build output..."
    mkdir -p "$INSTALL_DIR"

    # Copy the entire built app
    cp -r "$source_dir/out" "$INSTALL_DIR/"
    cp -r "$source_dir/node_modules" "$INSTALL_DIR/"
    cp "$source_dir/package.json" "$INSTALL_DIR/"

    # Find electron binary
    local electron_bin
    electron_bin=$(find "$INSTALL_DIR/node_modules/.bin" -name "electron" -type f 2>/dev/null | head -1)

    # Create launcher script
    cat > "$BIN_LINK" << LAUNCHER
#!/usr/bin/env bash
cd "$INSTALL_DIR"
exec ./node_modules/.bin/electron out/main/index.js "\$@"
LAUNCHER
    chmod +x "$BIN_LINK"
    log "Installed to $INSTALL_DIR"
}

create_desktop_entry() {
    info "Creating desktop entry..."

    # Extract or create icon
    local icon_path="$INSTALL_DIR/hexforge.svg"
    if [ -f "$INSTALL_DIR/out/renderer/assets/logo.svg" ]; then
        cp "$INSTALL_DIR/out/renderer/assets/logo.svg" "$icon_path" 2>/dev/null || true
    fi

    cat > "$DESKTOP_FILE" << DESKTOP
[Desktop Entry]
Name=HexForge
Comment=Web Application Penetration Testing Suite
Exec=hexforge %U
Icon=$icon_path
Terminal=false
Type=Application
Categories=Development;Security;Network;
Keywords=security;pentest;proxy;scanner;burp;
StartupWMClass=HexForge
DESKTOP

    update-desktop-database /usr/share/applications/ 2>/dev/null || true
    log "Desktop entry created"
}

uninstall_hexforge() {
    echo ""
    warn "Uninstalling HexForge..."
    rm -rf "$INSTALL_DIR"
    rm -f "$BIN_LINK"
    rm -f "$DESKTOP_FILE"
    update-desktop-database /usr/share/applications/ 2>/dev/null || true
    log "HexForge has been uninstalled."
    exit 0
}

print_success() {
    echo ""
    echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo -e "${GREEN}  HexForge installed successfully!${NC}"
    echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
    echo ""
    echo -e "  Launch:    ${BOLD}hexforge${NC}"
    echo -e "  Location:  ${BOLD}$INSTALL_DIR${NC}"
    echo -e "  Uninstall: ${BOLD}sudo bash install.sh --uninstall${NC}"
    echo ""
    echo -e "  ${YELLOW}Note: Active scanning sends payloads to targets.${NC}"
    echo -e "  ${YELLOW}Only test systems you are authorized to test.${NC}"
    echo ""
}

main() {
    print_banner

    # Handle flags
    case "${1:-}" in
        --uninstall|-u)
            check_root
            uninstall_hexforge
            ;;
        --help|-h)
            echo "Usage: sudo bash install.sh [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  --uninstall, -u    Remove HexForge"
            echo "  --help, -h         Show this help"
            exit 0
            ;;
    esac

    check_root
    detect_distro
    install_dependencies
    install_from_source
    create_desktop_entry
    print_success
}

main "$@"
