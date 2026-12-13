using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Forms;

namespace Skena.DesktopAgent
{
    internal static class Program
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
        private static readonly object OutputLock = new object();

        private static AutomationElement _activeWindow = null;
        private static Process _launchedProcess = null;
        private static AutomationFocusChangedEventHandler _focusHandler = null;

        [DllImport("user32.dll")]
        private static extern bool SetCursorPos(int x, int y);

        [DllImport("user32.dll")]
        private static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

        private const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
        private const uint MOUSEEVENTF_LEFTUP = 0x0004;

        [STAThread]
        private static void Main()
        {
            Console.InputEncoding = System.Text.Encoding.UTF8;
            Console.OutputEncoding = System.Text.Encoding.UTF8;

            string line;
            while ((line = Console.ReadLine()) != null)
            {
                if (string.IsNullOrWhiteSpace(line)) continue;
                string reqId = "";
                try
                {
                    var req = Json.Deserialize<Dictionary<string, object>>(line);
                    reqId = GetString(req, "id");
                    string cmd = GetString(req, "cmd");
                    object data = HandleCommand(cmd, req);
                    WriteJson(new Dictionary<string, object>
                    {
                        { "id", reqId },
                        { "ok", true },
                        { "data", data }
                    });
                    if (cmd == "shutdown") break;
                }
                catch (Exception ex)
                {
                    WriteJson(new Dictionary<string, object>
                    {
                        { "id", reqId },
                        { "ok", false },
                        { "error", ex.Message }
                    });
                }
            }

            StopRecording();
        }

        private static void WriteJson(object payload)
        {
            lock (OutputLock)
            {
                Console.WriteLine(Json.Serialize(payload));
                Console.Out.Flush();
            }
        }

        private static string GetString(Dictionary<string, object> map, string key)
        {
            if (map != null && map.ContainsKey(key) && map[key] != null)
            {
                return Convert.ToString(map[key]);
            }
            return "";
        }

        private static int GetInt(Dictionary<string, object> map, string key, int fallback)
        {
            if (map != null && map.ContainsKey(key) && map[key] != null)
            {
                int v;
                if (int.TryParse(Convert.ToString(map[key]), out v)) return v;
            }
            return fallback;
        }

        private static object HandleCommand(string cmd, Dictionary<string, object> req)
        {
            switch (cmd)
            {
                case "ping":
                    return new Dictionary<string, object> { { "runtime", "net48-uia" } };

                case "launch":
                    return LaunchApp(
                        GetString(req, "appPath"),
                        GetString(req, "arguments"),
                        GetString(req, "windowTitleContains"),
                        GetInt(req, "timeoutMs", 10000)
                    );

                case "attach":
                    return AttachWindow(
                        GetString(req, "windowTitleContains"),
                        GetInt(req, "pid", 0),
                        GetInt(req, "timeoutMs", 5000)
                    );

                case "inspect":
                    return InspectTree(GetInt(req, "maxNodes", 120));

                case "click":
                    return ClickElement(
                        GetString(req, "automationId"),
                        GetString(req, "name"),
                        GetString(req, "controlType")
                    );

                case "setText":
                    return SetElementText(
                        GetString(req, "automationId"),
                        GetString(req, "name"),
                        GetString(req, "controlType"),
                        GetString(req, "text")
                    );

                case "getText":
                    return GetElementText(
                        GetString(req, "automationId"),
                        GetString(req, "name"),
                        GetString(req, "controlType")
                    );

                case "recordStart":
                    StartRecording();
                    return new Dictionary<string, object> { { "recording", true } };

                case "recordStop":
                    StopRecording();
                    return new Dictionary<string, object> { { "recording", false } };

                case "close":
                    CloseActiveWindow();
                    return new Dictionary<string, object> { { "closed", true } };

                case "shutdown":
                    CloseActiveWindow();
                    return new Dictionary<string, object> { { "bye", true } };

                default:
                    throw new InvalidOperationException("Unknown desktop agent command: " + cmd);
            }
        }

        private static Dictionary<string, object> LaunchApp(string appPath, string arguments, string titleHint, int timeoutMs)
        {
            if (string.IsNullOrWhiteSpace(appPath))
            {
                throw new ArgumentException("appPath is required");
            }

            var psi = new ProcessStartInfo
            {
                FileName = appPath,
                Arguments = arguments ?? "",
                UseShellExecute = true
            };
            _launchedProcess = Process.Start(psi);

            var deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
            AutomationElement found = null;

            while (DateTime.UtcNow < deadline && found == null)
            {
                if (_launchedProcess != null && !_launchedProcess.HasExited)
                {
                    try
                    {
                        _launchedProcess.Refresh();
                        if (_launchedProcess.MainWindowHandle != IntPtr.Zero)
                        {
                            found = AutomationElement.FromHandle(_launchedProcess.MainWindowHandle);
                        }
                    }
                    catch { }
                }

                if (found == null && !string.IsNullOrWhiteSpace(titleHint))
                {
                    found = FindTopLevelWindowByTitle(titleHint);
                }

                if (found == null) Thread.Sleep(150);
            }

            if (found == null)
            {
                throw new TimeoutException("Timed out waiting for desktop window for: " + appPath);
            }

            _activeWindow = found;
            return DescribeElement(_activeWindow);
        }

        private static Dictionary<string, object> AttachWindow(string titleHint, int pid, int timeoutMs)
        {
            var deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
            AutomationElement found = null;

            while (DateTime.UtcNow < deadline && found == null)
            {
                if (pid > 0)
                {
                    found = AutomationElement.RootElement.FindFirst(
                        TreeScope.Children,
                        new PropertyCondition(AutomationElement.ProcessIdProperty, pid)
                    );
                }
                if (found == null && !string.IsNullOrWhiteSpace(titleHint))
                {
                    found = FindTopLevelWindowByTitle(titleHint);
                }
                if (found == null) Thread.Sleep(150);
            }

            if (found == null)
            {
                throw new InvalidOperationException("Could not find desktop window matching criteria");
            }

            _activeWindow = found;
            return DescribeElement(_activeWindow);
        }

        private static AutomationElement FindTopLevelWindowByTitle(string titleContains)
        {
            var children = AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition);
            foreach (AutomationElement win in children)
            {
                try
                {
                    string name = win.Current.Name ?? "";
                    if (name.IndexOf(titleContains, StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        return win;
                    }
                }
                catch { }
            }
            return null;
        }

        private static AutomationElement RequireActiveWindow()
        {
            if (_activeWindow == null)
            {
                throw new InvalidOperationException("No active desktop window. Call launch or attach first.");
            }
            return _activeWindow;
        }

        private static List<Dictionary<string, object>> InspectTree(int maxNodes)
        {
            var root = RequireActiveWindow();
            var list = new List<Dictionary<string, object>>();
            var queue = new Queue<AutomationElement>();
            queue.Enqueue(root);
            var walker = TreeWalker.ControlViewWalker;

            while (queue.Count > 0 && list.Count < maxNodes)
            {
                var current = queue.Dequeue();
                try
                {
                    list.Add(DescribeElement(current));
                    var child = walker.GetFirstChild(current);
                    while (child != null && list.Count + queue.Count < maxNodes * 2)
                    {
                        queue.Enqueue(child);
                        child = walker.GetNextSibling(child);
                    }
                }
                catch { }
            }
            return list;
        }

        private static AutomationElement FindTargetElement(string automationId, string name, string controlType)
        {
            var deadline = DateTime.UtcNow.AddMilliseconds(4000);
            while (DateTime.UtcNow < deadline)
            {
                var found = TryFindTargetElementOnce(automationId, name, controlType);
                if (found != null) return found;
                Thread.Sleep(150);
            }

            throw new InvalidOperationException(
                string.Format("Desktop element not found (automationId='{0}', name='{1}', controlType='{2}')", automationId, name, controlType)
            );
        }

        private static AutomationElement TryFindTargetElementOnce(string automationId, string name, string controlType)
        {
            var root = RequireActiveWindow();
            var conditions = new List<Condition>();

            if (!string.IsNullOrWhiteSpace(automationId))
            {
                conditions.Add(new PropertyCondition(AutomationElement.AutomationIdProperty, automationId));
            }
            if (!string.IsNullOrWhiteSpace(name))
            {
                conditions.Add(new PropertyCondition(AutomationElement.NameProperty, name));
            }

            Condition searchCond = conditions.Count == 0
                ? Condition.TrueCondition
                : (conditions.Count == 1 ? conditions[0] : new AndCondition(conditions.ToArray()));

            if (string.IsNullOrWhiteSpace(controlType))
            {
                var direct = root.FindFirst(TreeScope.Descendants, searchCond);
                if (direct != null) return direct;
            }
            else
            {
                var all = root.FindAll(TreeScope.Descendants, searchCond);
                foreach (AutomationElement el in all)
                {
                    try
                    {
                        string ct = NormalizeControlType(el.Current.ControlType);
                        if (string.Equals(ct, controlType, StringComparison.OrdinalIgnoreCase))
                        {
                            return el;
                        }
                    }
                    catch { }
                }
            }

            // Fallback: substring match on Name when exact match fails (useful for Calculator display)
            if (!string.IsNullOrWhiteSpace(name))
            {
                var all = root.FindAll(TreeScope.Descendants, Condition.TrueCondition);
                foreach (AutomationElement el in all)
                {
                    try
                    {
                        string elName = el.Current.Name ?? "";
                        if (elName.IndexOf(name, StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            return el;
                        }
                    }
                    catch { }
                }
            }

            return null;
        }

        private static Dictionary<string, object> ClickElement(string automationId, string name, string controlType)
        {
            var el = FindTargetElement(automationId, name, controlType);
            object pattern;
            if (el.TryGetCurrentPattern(InvokePattern.Pattern, out pattern))
            {
                ((InvokePattern)pattern).Invoke();
                return DescribeElement(el);
            }
            if (el.TryGetCurrentPattern(TogglePattern.Pattern, out pattern))
            {
                ((TogglePattern)pattern).Toggle();
                return DescribeElement(el);
            }
            if (el.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern))
            {
                ((SelectionItemPattern)pattern).Select();
                return DescribeElement(el);
            }

            Rect rect = el.Current.BoundingRectangle;
            if (rect.IsEmpty || rect.Width <= 0 || rect.Height <= 0)
            {
                throw new InvalidOperationException("Element has no InvokePattern and no clickable bounds");
            }
            int cx = (int)(rect.Left + rect.Width / 2);
            int cy = (int)(rect.Top + rect.Height / 2);
            SetCursorPos(cx, cy);
            mouse_event(MOUSEEVENTF_LEFTDOWN | MOUSEEVENTF_LEFTUP, 0, 0, 0, UIntPtr.Zero);
            return DescribeElement(el);
        }

        private static Dictionary<string, object> SetElementText(string automationId, string name, string controlType, string text)
        {
            var el = FindTargetElement(automationId, name, controlType);
            object pattern;
            if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
            {
                var vp = (ValuePattern)pattern;
                if (!vp.Current.IsReadOnly)
                {
                    vp.SetValue(text ?? "");
                    return DescribeElement(el);
                }
            }

            el.SetFocus();
            Thread.Sleep(100);
            SendKeys.SendWait("^a");
            Thread.Sleep(50);
            SendKeys.SendWait(EscapeSendKeys(text ?? ""));
            return DescribeElement(el);
        }

        private static string EscapeSendKeys(string text)
        {
            var sb = new System.Text.StringBuilder();
            foreach (char c in text)
            {
                if ("+^%~(){}[]".IndexOf(c) >= 0) sb.Append("{").Append(c).Append("}");
                else sb.Append(c);
            }
            return sb.ToString();
        }

        private static Dictionary<string, object> GetElementText(string automationId, string name, string controlType)
        {
            var el = FindTargetElement(automationId, name, controlType);
            string text = "";
            object pattern;
            if (el.TryGetCurrentPattern(TextPattern.Pattern, out pattern))
            {
                text = ((TextPattern)pattern).DocumentRange.GetText(-1) ?? "";
            }
            else if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pattern))
            {
                text = ((ValuePattern)pattern).Current.Value ?? "";
            }
            else
            {
                text = el.Current.Name ?? "";
            }

            return new Dictionary<string, object>
            {
                { "text", text.TrimEnd('\r', '\n') },
                { "element", DescribeElement(el) }
            };
        }

        private static void StartRecording()
        {
            StopRecording();
            var win = RequireActiveWindow();
            int targetPid = win.Current.ProcessId;

            _focusHandler = (sender, e) =>
            {
                try
                {
                    var el = sender as AutomationElement;
                    if (el == null) return;
                    if (el.Current.ProcessId != targetPid) return;
                    WriteJson(new Dictionary<string, object>
                    {
                        { "event", "record" },
                        { "node", DescribeElement(el) }
                    });
                }
                catch { }
            };
            Automation.AddAutomationFocusChangedEventHandler(_focusHandler);
        }

        private static void StopRecording()
        {
            if (_focusHandler != null)
            {
                try { Automation.RemoveAutomationFocusChangedEventHandler(_focusHandler); } catch { }
                _focusHandler = null;
            }
        }

        private static void CloseActiveWindow()
        {
            StopRecording();
            if (_activeWindow != null)
            {
                try
                {
                    object pattern;
                    if (_activeWindow.TryGetCurrentPattern(WindowPattern.Pattern, out pattern))
                    {
                        ((WindowPattern)pattern).Close();
                        Thread.Sleep(200);
                    }
                }
                catch { }
                try
                {
                    int pid = _activeWindow.Current.ProcessId;
                    var proc = Process.GetProcessById(pid);
                    if (!proc.HasExited) proc.Kill();
                }
                catch { }
                _activeWindow = null;
            }

            if (_launchedProcess != null)
            {
                try
                {
                    if (!_launchedProcess.HasExited) _launchedProcess.Kill();
                }
                catch { }
                _launchedProcess = null;
            }
        }

        private static string NormalizeControlType(ControlType ct)
        {
            if (ct == null) return "Unknown";
            string progId = ct.ProgrammaticName ?? "ControlType.Unknown";
            return progId.StartsWith("ControlType.") ? progId.Substring("ControlType.".Length) : progId;
        }

        private static Dictionary<string, object> DescribeElement(AutomationElement el)
        {
            Rect r = Rect.Empty;
            try { r = el.Current.BoundingRectangle; } catch { }

            return new Dictionary<string, object>
            {
                { "name", el.Current.Name ?? "" },
                { "automationId", el.Current.AutomationId ?? "" },
                { "controlType", NormalizeControlType(el.Current.ControlType) },
                { "className", el.Current.ClassName ?? "" },
                { "pid", el.Current.ProcessId },
                { "isEnabled", el.Current.IsEnabled },
                {
                    "bounds",
                    r.IsEmpty || double.IsInfinity(r.Left)
                        ? null
                        : new Dictionary<string, object>
                        {
                            { "x", (int)r.Left },
                            { "y", (int)r.Top },
                            { "width", (int)r.Width },
                            { "height", (int)r.Height }
                        }
                }
            };
        }
    }
}
