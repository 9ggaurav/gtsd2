import requests
import time
import socket
import subprocess
import psutil
import threading
import sys

# winreg is Windows only. We try to import it so it doesn't crash strictly on syntax validation, 
# but the functions are inherently going to expect Windows.
try:
    import winreg
except ImportError:
    pass

from config import ADMIN_SERVER, CHECK_INTERVAL

pc_name = socket.gethostname()

last_mode = None
site_opened = False
known_drives = set()

# Max tabs allowed in Lab/Exam modes
MAX_TABS = 2


def register():
    try:
        requests.post(
            f"{ADMIN_SERVER}/register",
            json={"pc_name": pc_name},
            timeout=3
        )
        print("Registered with admin")
    except:
        print("Server not reachable")


def heartbeat():
    try:
        requests.post(
            f"{ADMIN_SERVER}/heartbeat",
            json={"pc_name": pc_name},
            timeout=3
        )
    except:
        pass


def send_log(action, details=""):
    try:
        requests.post(
            f"{ADMIN_SERVER}/log",
            json={
                "pc_name": pc_name,
                "action": action,
                "details": details
            },
            timeout=3
        )
    except:
        pass


def fetch_rules():
    try:
        r = requests.get(f"{ADMIN_SERVER}/rules", timeout=3)
        return r.json()
    except:
        return None


# -------------------------------------------------------------
# USB Detection Thread
# -------------------------------------------------------------
def monitor_drives():
    global known_drives
    # Initial scan
    for part in psutil.disk_partitions(all=False):
        known_drives.add(part.device)

    while True:
        time.sleep(2)
        current_drives = set()
        for part in psutil.disk_partitions(all=False):
            current_drives.add(part.device)
        
        new_drives = current_drives - known_drives
        if new_drives:
            for drive in new_drives:
                send_log("USB_CONNECTED", f"A new drive was connected: {drive}")
        
        known_drives = current_drives


# -------------------------------------------------------------
# Chrome Policy Management via Registry
# -------------------------------------------------------------
def clear_chrome_policies():
    if sys.platform != "win32":
        return
    try:
        key_path = r"SOFTWARE\Policies\Google\Chrome"
        
        # Best effort deletion
        try:
            winreg.DeleteKey(winreg.HKEY_LOCAL_MACHINE, key_path + r"\URLBlocklist")
        except: pass
        
        try:
            winreg.DeleteKey(winreg.HKEY_LOCAL_MACHINE, key_path + r"\URLAllowlist")
        except: pass

        print("Cleared Chrome Policies.")
    except Exception as e:
        print("Failed to clear Chrome Policies.", e)

def set_chrome_policies(allowlist):
    if sys.platform != "win32":
        return
    clear_chrome_policies() # Clear first
    try:
        key_path = r"SOFTWARE\Policies\Google\Chrome"
        key = winreg.CreateKeyEx(winreg.HKEY_LOCAL_MACHINE, key_path, 0, winreg.KEY_SET_VALUE | winreg.KEY_CREATE_SUB_KEY)

        
        # Blocklist all
        blocklist_key_path = key_path + r"\URLBlocklist"
        blocklist_key = winreg.CreateKeyEx(winreg.HKEY_LOCAL_MACHINE, blocklist_key_path, 0, winreg.KEY_SET_VALUE)
        winreg.SetValueEx(blocklist_key, "1", 0, winreg.REG_SZ, "*")
        winreg.CloseKey(blocklist_key)
        
        # Allowlist permitted sites
        allowlist_key_path = key_path + r"\URLAllowlist"
        allowlist_key = winreg.CreateKeyEx(winreg.HKEY_LOCAL_MACHINE, allowlist_key_path, 0, winreg.KEY_SET_VALUE)
        
        # We need to clear old allowlist first, but for simplicity we overwrite existing values and delete others to be safe Ideally we just delete the subkey first if it exists.
        
        for idx, site in enumerate(allowlist, 1):
            winreg.SetValueEx(allowlist_key, str(idx), 0, winreg.REG_SZ, site)
        
        # Add basic Google domains so they can search if permitted, or just strictly stick to logic
        winreg.CloseKey(allowlist_key)
        winreg.CloseKey(key)
        print("Set Chrome Policies successfully.")
    except Exception as e:
        print("Failed to set Chrome Policies. Need Admin rights?", e)



# -------------------------------------------------------------
# Chrome CDP Tab Monitoring
# -------------------------------------------------------------
def monitor_chrome_tabs():
    global last_mode
    while True:
        time.sleep(2)
        if last_mode in ["lab", "exam"]:
            try:
                # Fetch open tabs using DevTools Protocol
                r = requests.get("http://127.0.0.1:9222/json", timeout=2)
                tabs = r.json()
                
                # Filter out backgrounds, extensions etc, only count 'page'
                pages = [t for t in tabs if t.get("type") == "page"]
                
                if len(pages) > MAX_TABS:
                    # Close the most recent pages above max limit
                    # Reverse sort might be needed to close the newest, or just close the last one in the list
                    tab_to_close = pages[-1]
                    requests.get(f"http://127.0.0.1:9222/json/close/{tab_to_close['id']}", timeout=2)
                    send_log("TAB_LIMIT_EXCEEDED", f"Closed tab: {tab_to_close.get('title', 'Unknown')} (Limit is {MAX_TABS})")
            except:
                # Chrome not running with CDP or connection refused
                pass


# -------------------------------------------------------------
# Process Management
# -------------------------------------------------------------
SAFE_PROCESSES = [
    "system","idle","explorer.exe","winlogon.exe","csrss.exe",
    "services.exe","lsass.exe","svchost.exe","dwm.exe",
    "python.exe","cmd.exe","bash.exe","powershell.exe",
    "conhost.exe", "runtimebroker.exe", "searchhost.exe",
    "startmenuexperiencehost.exe", "shellexperiencehost.exe",
    "textinputhost.exe", "taskhostw.exe", "ctfmon.exe",
    "labwallclient.exe"
]

# Add self dynamically if compiled or running via python
if getattr(sys, 'frozen', False):
    import os
    SAFE_PROCESSES.append(os.path.basename(sys.executable).lower())
else:
    import os
    SAFE_PROCESSES.append(os.path.basename(sys.argv[0]).lower())

def kill_unallowed(allowed):
    allowed = [a.lower() for a in allowed]

    for proc in psutil.process_iter(["pid", "name"]):
        try:
            name = proc.info["name"]
            if not name:
                continue
            name = name.lower()

            if name in SAFE_PROCESSES:
                continue

            if name not in allowed:
                print(f"Killing unauthorized process: {name}")
                proc.kill()
                send_log("PROCESS_KILLED", f"Terminated unauthorized app: {name}")
        except:
            pass


def kill_chrome():
    chrome_killed = False
    for proc in psutil.process_iter(["name"]):
        try:
            if proc.info["name"] and proc.info["name"].lower() == "chrome.exe":
                proc.kill()
                chrome_killed = True
        except:
            pass
    if chrome_killed:
        time.sleep(1) # wait for process to fully terminate to avoid CDP port bind errors


def open_sites(sites):
    import os
    chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    if not os.path.exists(chrome_path):
        chrome_path_x86 = r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
        if os.path.exists(chrome_path_x86):
            chrome_path = chrome_path_x86
        else:
            print("Could not find chrome.exe in standard directories.")
            return

    # Launch Chrome with CDP port open
    subprocess.Popen([chrome_path, "--remote-debugging-port=9222"] + sites)


# -------------------------------------------------------------
# Modes
# -------------------------------------------------------------
def normal_mode():
    print("Normal mode active")


def lab_mode(rules):
    global site_opened
    allowed_apps = rules["lab_allowed_apps"] + ["chrome.exe", "explorer.exe"]
    kill_unallowed(allowed_apps)

    sites = rules["lab_allowed_websites"]
    if sites and not site_opened:
        print("Opening allowed lab websites")
        kill_chrome()
        open_sites(sites)
        site_opened = True


def exam_mode(rules):
    global site_opened
    allowed_apps = ["chrome.exe", "explorer.exe"]
    kill_unallowed(allowed_apps)

    sites = rules["exam_allowed_websites"]
    if sites and not site_opened:
        print("Opening exam website")
        kill_chrome()
        open_sites(sites)
        site_opened = True


# -------------------------------------------------------------
# Main Loop
# -------------------------------------------------------------
def main():
    global last_mode
    global site_opened

    register()

    # Start detached threads for constant monitoring
    threading.Thread(target=monitor_drives, daemon=True).start()
    threading.Thread(target=monitor_chrome_tabs, daemon=True).start()

    while True:
        heartbeat()
        rules = fetch_rules()

        if not rules:
            time.sleep(CHECK_INTERVAL)
            continue

        mode = rules["mode"]

        if mode != last_mode:
            print(f"\nMode changed → {mode}")
            site_opened = False
            last_mode = mode
            
            # Policy cleanup or setup on mode change
            if mode == "normal":
                clear_chrome_policies()
            elif mode == "lab":
                set_chrome_policies(rules.get("lab_allowed_websites", []))
            elif mode == "exam":
                set_chrome_policies(rules.get("exam_allowed_websites", []))

        # We also want to re-apply policies if the rules change dynamically while in the same mode
        # That logic could be refined, but for simplicity we rely on mode switches.
        # Although, let's continually enforce process constraints:
        if mode == "normal":
            normal_mode()
        elif mode == "lab":
            lab_mode(rules)
        elif mode == "exam":
            exam_mode(rules)

        time.sleep(CHECK_INTERVAL)


if __name__ == "__main__":
    main()