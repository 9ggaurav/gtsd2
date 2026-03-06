@echo off
echo =======================================================
echo     LabWall Client - Windows Executable Builder
echo =======================================================
echo.
echo Make sure you have Python installed and added to PATH.
echo.

echo [1/3] Installing dependencies...
pip install -r reqs.txt
pip install pyinstaller

echo.
echo [2/3] Building executable with PyInstaller...
echo This will package agent.py into a single .exe file.
pyinstaller --noconfirm --onefile --windowed --uac-admin --name "LabWallClient" agent.py

echo.
echo [3/3] Build complete!
echo You can find the resulting executable "LabWallClient.exe" inside the "dist" directory.
echo.
echo Note: The generic build might flag some antiviruses. If so, add an exclusion for it.
echo Administrator privileges will be requested automatically when someone runs the .exe 
echo because of the --uac-admin flag (required for modifying Chrome's Windows Registry Policies).
echo.
pause
