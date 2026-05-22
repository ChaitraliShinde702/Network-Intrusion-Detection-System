# -*- mode: python ; coding: utf-8 -*-
# ════════════════════════════════════════════════════════════
# NIDS Agent — PyInstaller Build Spec
# ════════════════════════════════════════════════════════════
# Build with:  pyinstaller nids_agent.spec
# Output:      dist/nids-agent.exe (single file)
# ════════════════════════════════════════════════════════════

import sys
from PyInstaller.utils.hooks import collect_submodules, collect_data_files

# Scapy has many dynamic imports — collect them all
scapy_hiddenimports = collect_submodules('scapy')
scapy_datas = collect_data_files('scapy')

a = Analysis(
    ['nids_agent.py'],
    pathex=[],
    binaries=[],
    datas=scapy_datas,
    hiddenimports=[
        *scapy_hiddenimports,
        'requests',
        'urllib3',
        'certifi',
        'charset_normalizer',
        'idna',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        'tkinter',
        'matplotlib',
        'PIL',
        'scipy',
        'numpy',
        'pandas',
    ],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='nids-agent',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,           # CLI app — needs a terminal window
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    icon=None,              # Add icon path here if you want a custom icon
)
