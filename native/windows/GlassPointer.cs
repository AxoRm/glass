using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using Accessibility;

[ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface AccessibleServices {
    [PreserveSig] int QueryService(ref Guid service, ref Guid iid, out IntPtr ptr);
}
[ComImport, Guid("E89F726E-C4F4-4C19-BB19-B647D7FA8478"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface AccessibleStates {
    void _VtblGap1_32();
    [PreserveSig] int GetStates(out int states);
    void _VtblGap2_9();
    [PreserveSig] int GetAttributes([MarshalAs(UnmanagedType.BStr)] out string attributes);
}

[ComImport, Guid("B70D9F59-3B5A-4DBA-AB9E-22012F607DF5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface AccessibleAction {
    void _VtblGap1_4();
    [PreserveSig] int GetName(int index, [MarshalAs(UnmanagedType.BStr)] out string name);
}

internal static class GlassPointer {
    const uint NonClientHitTest = 0x0084, Block = 1, AbortIfHung = 2, ErrorOnExit = 0x20;
    const int Left = 10, Right = 11, Top = 12, TopLeft = 13, TopRight = 14, Bottom = 15, BottomLeft = 16, BottomRight = 17;
    const int Editable = 0x8;
    const int Linked = 0x400000, Unavailable = 0x1, Invisible = 0x8000, Focusable = 0x100000;
    const int GripRole = 4, SeparatorRole = 21, CellRole = 29, ListItemRole = 34, TabRole = 37, TabListRole = 60;
    const int DropDownButtonRole = 56, MenuButtonRole = 57, DropDownGridRole = 58;
    const uint ClientObject = 0xfffffffc, NextWindow = 2, SkipInactiveChildren = 7;
    const int ExtendedStyle = -20, Transparent = 0x20, ClassCursor = -12;
    const int ClientRole = 10, MenuItemRole = 12, DocumentRole = 15, PaneRole = 16, GroupRole = 20;
    const int LinkRole = 30, GraphicRole = 40, StaticRole = 41, TextRole = 42, SliderRole = 51;
    const int ButtonRole = 43, CheckRole = 44, RadioRole = 45, ScrollbarRole = 3;

    [StructLayout(LayoutKind.Sequential)]
    struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)]
    struct Rect {
        public int Left, Top, Right, Bottom;
        public bool Contains(Point p) {
            return p.X >= Left && p.Y >= Top && p.X < Right && p.Y < Bottom;
        }
    }

    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window, uint command);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeoutW(IntPtr window, uint message, IntPtr wParam, IntPtr lParam, uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr window, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect bounds);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window, ref Point p);
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr window, ref Point p);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr window, int index);
    [DllImport("user32.dll")] static extern IntPtr GetClassLongPtrW(IntPtr window, int index);
    [DllImport("user32.dll")] static extern IntPtr LoadCursorW(IntPtr instance, IntPtr id);
    [DllImport("user32.dll")] static extern IntPtr ChildWindowFromPointEx(IntPtr window, Point point, uint flags);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder value, int capacity);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, uint key, out int value, uint size);
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr window, uint id, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IAccessible acc);

    static uint owner;
    static IntPtr lastBrowser;
    const int FallbackBudgetMs = 90;
    static readonly Stopwatch lookupTime = new Stopwatch();
    static readonly Dictionary<IntPtr,string> shapes = new Dictionary<IntPtr,string>();
    static void Register(int id, string shape) {
        IntPtr cursor = LoadCursorW(IntPtr.Zero, new IntPtr(id));
        if (cursor != IntPtr.Zero) shapes[cursor] = shape;
    }

    static string FrameShape(IntPtr window, Point point) {
        if (point.X < short.MinValue || point.X > short.MaxValue || point.Y < short.MinValue || point.Y > short.MaxValue) return null;
        IntPtr coords = new IntPtr((point.X & 0xffff) | (point.Y << 16));
        IntPtr hit;
        if (SendMessageTimeoutW(window, NonClientHitTest, IntPtr.Zero, coords, Block | AbortIfHung | ErrorOnExit, 20, out hit) == IntPtr.Zero) return null;
        switch (hit.ToInt64()) {
            case Left: case Right: return "ew-resize";
            case Top: case Bottom: return "ns-resize";
            case TopLeft: case BottomRight: return "nwse-resize";
            case TopRight: case BottomLeft: return "nesw-resize";
            default: return null;
        }
    }

    static IntPtr Behind(IntPtr panel, Point point, out string frame) {
        frame = null;
        IntPtr win = panel;
        for (int i = 0; i < 1024; i++) {
            win = GetWindow(win, NextWindow);
            if (win == IntPtr.Zero || win == panel) break;
            Rect bounds;
            uint pid;
            int cloaked;
            if (!IsWindowVisible(win) || IsIconic(win) || !GetWindowRect(win, out bounds) || !bounds.Contains(point)) continue;
            if (GetWindowThreadProcessId(win, out pid) == 0 || pid == owner || (GetWindowLongW(win, ExtendedStyle) & Transparent) != 0) continue;
            if (DwmGetWindowAttribute(win, 14, out cloaked, 4) == 0 && cloaked != 0) continue;
            frame = FrameShape(win, point);
            if (frame != null) return win;
            for (int depth = 0; depth < 16; depth++) {
                Point local = point;
                Rect client;
                if (!ScreenToClient(win, ref local) || !GetClientRect(win, out client) || !client.Contains(local)) return IntPtr.Zero;
                IntPtr child = ChildWindowFromPointEx(win, local, SkipInactiveChildren);
                if (child == IntPtr.Zero || child == win) break;
                win = child;
            }
            return win;
        }
        return IntPtr.Zero;
    }

    static bool StyledControl(string[] fields) {
        foreach (var field in fields) {
            if (field.StartsWith("class:", StringComparison.Ordinal) && field.Length > 6) return true;
            if (field == "display:flex") return true;
        }
        return false;
    }

    static bool BodyText(string[] fields) {
        foreach (var field in fields) {
            switch (field) {
                case "tag:p": case "tag:article": case "tag:blockquote": case "tag:pre":
                case "tag:h1": case "tag:h2": case "tag:h3": case "tag:h4": case "tag:h5": case "tag:h6":
                    return true;
                case "tag:div": case "tag:li":
                    return Array.IndexOf(fields, "display:block") >= 0 || Array.IndexOf(fields, "display:list-item") >= 0;
            }
        }
        return false;
    }

    static string CssShape(string value) {
        switch (value) {
            case "n-resize": case "s-resize": case "row-resize": return "ns-resize";
            case "e-resize": case "w-resize": case "col-resize": return "ew-resize";
            case "se-resize": case "nw-resize": return "nwse-resize";
            case "ne-resize": case "sw-resize": return "nesw-resize";
            case "all-scroll": return "move";
            case "default": case "pointer": case "text": case "vertical-text": case "context-menu":
            case "help": case "progress": case "wait": case "crosshair": case "cell":
            case "copy": case "alias": case "move": case "grab": case "grabbing":
            case "not-allowed": case "no-drop": case "zoom-in": case "zoom-out":
            case "ew-resize": case "ns-resize": case "nwse-resize": case "nesw-resize": return value;
            default: return null;
        }
    }

    static string ClassCursorShape(IAccessible element, string[] fields) {
        const string marker = "glass-cursor-v1-";
        const string utility = "cursor-";
        string fallback = null;
        foreach (var field in fields) {
            if (!field.StartsWith("class:", StringComparison.Ordinal)) continue;
            foreach (var token in field.Substring(6).Split(' ')) {
                if (token.StartsWith(marker, StringComparison.Ordinal)) {
                    var exact = CssShape(token.Substring(marker.Length));
                    if (exact != null) return exact;
                }
                if (token.StartsWith(utility, StringComparison.Ordinal)) {
                    fallback = CssShape(token.Substring(utility.Length)) ?? fallback;
                    continue;
                }
                int split = token.LastIndexOf('-');
                if (split <= 0) continue;
                string prefix = token.Substring(0, split);
                if (prefix != "ui-resizable" && !prefix.EndsWith("resizable-handle", StringComparison.Ordinal)
                    && !prefix.EndsWith("resize-handle", StringComparison.Ordinal)) continue;
                fallback = fallback ?? CssShape(token.Substring(split + 1) + "-resize");
            }
        }
        if (fallback != null && (Convert.ToInt32(element.get_accState(0)) & Unavailable) != 0) return "default";
        return fallback;
    }

    static string WebShape(IAccessible element, int role, bool overText, bool disabled = false) {
        string fallback = disabled ? "default" : role == TextRole ? "text" : role == LinkRole ? "pointer" : null;
        var services = element as AccessibleServices;
        if (services == null) return fallback;
        Guid service = typeof(IAccessible).GUID, iid = typeof(AccessibleStates).GUID;
        IntPtr ptr;
        if (services.QueryService(ref service, ref iid, out ptr) != 0 || ptr == IntPtr.Zero) return fallback;
        try {
            var info = Marshal.GetTypedObjectForIUnknown(ptr, typeof(AccessibleStates)) as AccessibleStates;
            if (info == null) return fallback;
            try {
                string attributes;
                string[] fields = null;
                if (role != StaticRole && info.GetAttributes(out attributes) == 0 && !String.IsNullOrEmpty(attributes)) {
                    fields = attributes.Split(';');
                    string css = ClassCursorShape(element, fields);
                    if (css != null) return css;
                }
                if (disabled || role == LinkRole || role == SliderRole) return fallback;
                int state;
                if (role != ButtonRole && info.GetStates(out state) == 0 && (state & Editable) != 0) return "text";
                if (role == GroupRole || role == GraphicRole || role == ListItemRole || role == DocumentRole ||
                    role == SeparatorRole || role == GripRole) {
                    int flags = Convert.ToInt32(element.get_accState(0));
                    if ((flags & Unavailable) != 0) return "default";
                    if (role == SeparatorRole || role == GripRole) return null;
                    var action = info as AccessibleAction;
                    string verb;
                    bool clickable = action != null && action.GetName(0, out verb) == 0 && verb == "click";
                    if (clickable) return "pointer";
                    if (!overText && (role != GroupRole || (flags & Focusable) == 0)) return null;
                    if (fields == null) return null;
                    if ((flags & Focusable) != 0 && Array.IndexOf(fields, "tag:a") >= 0) return "pointer";
                    return overText && BodyText(fields) ? "text" : null;
                }
                if (role == ButtonRole || role == CheckRole || role == RadioRole || role == MenuItemRole ||
                    role == TextRole || role == CellRole || role == TabRole) {
                    if (fields == null) return fallback;
                    if (role == TextRole) {
                        if (Array.IndexOf(fields, "tag:label") >= 0 && StyledControl(fields)) return "pointer";
                        foreach (var field in fields) {
                            switch (field) {
                                case "tag:strong": case "tag:em": case "tag:code": case "tag:abbr":
                                case "tag:legend": case "tag:label": return null;
                            }
                        }
                        return "text";
                    }
                    if (role == TabRole) {
                        return Array.IndexOf(fields, "xml-roles:tab") >= 0 ? "pointer" : null;
                    }
                    if (role == CellRole) {
                        return Array.IndexOf(fields, "xml-roles:gridcell") >= 0 && !String.IsNullOrEmpty(element.get_accDefaultAction(0))
                            ? "pointer" : null;
                    }
                    bool explicitButton = Array.IndexOf(fields, "xml-roles:button") >= 0;
                    if (explicitButton && Array.IndexOf(fields, "display:inline-block") >= 0 && !StyledControl(fields)) return "default";
                    bool explicitControl = explicitButton ||
                        Array.IndexOf(fields, "xml-roles:radio") >= 0 || Array.IndexOf(fields, "xml-roles:checkbox") >= 0 ||
                        Array.IndexOf(fields, "xml-roles:switch") >= 0 || Array.IndexOf(fields, "xml-roles:menuitem") >= 0 ||
                        Array.IndexOf(fields, "xml-roles:menuitemcheckbox") >= 0 || Array.IndexOf(fields, "xml-roles:menuitemradio") >= 0;
                    bool htmlControl = Array.IndexOf(fields, "tag:button") >= 0 || Array.IndexOf(fields, "tag:input") >= 0 ||
                        Array.IndexOf(fields, "tag:summary") >= 0;
                    return explicitControl || (htmlControl && StyledControl(fields)) ? "pointer" : null;
                }
                return null;
            } finally {
                Marshal.ReleaseComObject(info);
            }
        } finally {
            Marshal.Release(ptr);
        }
    }

    static Rect Area(IAccessible node, int child) {
        int left, top, width, height;
        node.accLocation(out left, out top, out width, out height, child);
        return new Rect { Left = left, Top = top, Right = left + width, Bottom = top + height };
    }

    static string DividerShape(IAccessible node, int child, int role) {
        int state = Convert.ToInt32(node.get_accState(child));
        if ((state & Unavailable) != 0 || (role == SeparatorRole && (state & Focusable) == 0)) return null;
        var area = Area(node, child);
        int width = area.Right - area.Left, height = area.Bottom - area.Top;
        if (width <= 0 || height <= 0) return null;
        if (height >= width * 3) return "ew-resize";
        if (width >= height * 3) return "ns-resize";
        return role == GripRole ? "nwse-resize" : null;
    }

    static IAccessible Hit(IAccessible node, Point point, List<object> objects, out int child) {
        child = 0;
        for (int depth = 0; depth < 8; depth++) {
            object hit = node.accHitTest(point.X, point.Y);
            if (hit is int) {
                child = (int)hit;
                break;
            }
            var next = hit as IAccessible;
            if (next == null) break;
            objects.Add(next);
            if (next == node) break;
            node = next;
        }
        return node;
    }

    static bool PanelPair(Rect before, Rect after, int across, int along, int band) {
        return across >= after.Left && across - after.Left < band && along >= after.Top && along < after.Bottom
            && before.Right <= after.Left && after.Left - before.Right <= band
            && Math.Abs(before.Top - after.Top) <= band && Math.Abs(before.Bottom - after.Bottom) <= band
            && before.Right - before.Left >= band * 32 && after.Right - after.Left >= band * 32
            && after.Bottom - after.Top >= band * 48;
    }

    static Rect Transpose(Rect area) {
        return new Rect { Left = area.Top, Right = area.Bottom, Top = area.Left, Bottom = area.Right };
    }

    static string HandleShape(IAccessible node, Rect area, int band, List<object> objects) {
        bool vertical = area.Right - area.Left < area.Bottom - area.Top;
        var handle = vertical ? area : Transpose(area);
        int width = handle.Right - handle.Left;
        if (width < band || width > band * 5 || handle.Bottom - handle.Top < band * 36
            || node.accChildCount != 0 || (Convert.ToInt32(node.get_accState(0)) & (Unavailable | Focusable)) != 0) return null;
        var parent = node.accParent as IAccessible;
        if (parent == null) return null;
        objects.Add(parent);
        var bounds = Area(parent, 0);
        if (!vertical) bounds = Transpose(bounds);
        if (Math.Abs(bounds.Top - handle.Top) > band || Math.Abs(bounds.Bottom - handle.Bottom) > band
            || handle.Left - bounds.Left < band * 16 || bounds.Right - handle.Right < band * 16) return null;
        return vertical ? "ew-resize" : "ns-resize";
    }

    static string PaneShape(IntPtr window, IAccessible root, IAccessible node, Point point, List<object> objects) {
        var area = Area(node, 0);
        if (!area.Contains(point)) return null;
        int band = Math.Max(2, ((int)GetDpiForWindow(window) + 47) / 48);
        if (area.Right - area.Left <= band * 5 || area.Bottom - area.Top <= band * 5)
            return HandleShape(node, area, band, objects);
        if (point.X - area.Left < band * 5 || point.Y - area.Top < band * 5) {
            int index;
            var exact = Hit(root, point, objects, out index);
            if (index == 0 && exact != node && Convert.ToInt32(exact.get_accRole(0)) == GroupRole) {
                var bounds = Area(exact, 0);
                if (bounds.Contains(point)) {
                    var shape = HandleShape(exact, bounds, band, objects);
                    if (shape != null) return shape;
                }
            }
        }
        var probe = point;
        if (point.X - area.Left < band) probe.X = area.Left - 1;
        else if (point.Y - area.Top < band) probe.Y = area.Top - 1;
        else if (area.Right - area.Left < band * 48 || area.Bottom - area.Top < band * 48) return null;
        if (probe.X != point.X || probe.Y != point.Y) {
            int child;
            var candidate = Hit(root, probe, objects, out child);
            if (child == 0 && Convert.ToInt32(candidate.get_accRole(0)) == GroupRole && candidate.accChildCount >= 2) {
                node = candidate;
            } else {
                var parent = node.accParent as IAccessible;
                if (parent == null) return null;
                objects.Add(parent);
                if (Convert.ToInt32(parent.get_accRole(0)) != GroupRole) return null;
                node = parent;
            }
        }
        int count = node.accChildCount;
        if (count < 2 || count > 8) return null;
        var panes = new List<Rect>(count);
        for (int i = 1; i <= count; i++) {
            var pane = node.get_accChild(i) as IAccessible;
            if (pane == null) continue;
            objects.Add(pane);
            var current = Area(pane, 0);
            if (current.Right - current.Left < band * 32 || current.Bottom - current.Top < band * 32) continue;
            foreach (var other in panes) {
                var left = current.Left < other.Left ? current : other;
                var right = current.Left < other.Left ? other : current;
                if (PanelPair(left, right, point.X, point.Y, band)) return "ew-resize";
                var top = current.Top < other.Top ? current : other;
                var bottom = current.Top < other.Top ? other : current;
                if (PanelPair(Transpose(top), Transpose(bottom), point.Y, point.X, band)) return "ns-resize";
            }
            panes.Add(current);
        }
        return null;
    }

    static string Role(IAccessible node, int child, int role, bool overText = false) {
        if (role == SeparatorRole || role == GripRole) {
            var handle = child == 0 ? WebShape(node, role, false) : null;
            return handle ?? DividerShape(node, child, role);
        }
        if (role == TextRole) return child == 0 ? WebShape(node, role, overText) : "text";
        if (role == DropDownButtonRole || role == MenuButtonRole || role == DropDownGridRole) role = ButtonRole;
        if (role == ButtonRole || role == CheckRole || role == RadioRole || role == MenuItemRole ||
            role == CellRole || role == TabRole || role == SliderRole || role == LinkRole) {
            bool disabled = (Convert.ToInt32(node.get_accState(child)) & Unavailable) != 0;
            if (child != 0) return !disabled && role == LinkRole ? "pointer" : "default";
            return WebShape(node, role, overText, disabled) ?? "default";
        }
        if (role == ScrollbarRole) return "default";
        if (role == StaticRole && child != 0 && (Convert.ToInt32(node.get_accState(child)) & Linked) != 0) return "pointer";
        if (child == 0 && (role == StaticRole || role == GroupRole || role == GraphicRole || role == ListItemRole || role == DocumentRole)) return WebShape(node, role, overText);
        return null;
    }

    static bool CoversWindow(IAccessible node, IntPtr window) {
        Rect bounds;
        if (!GetWindowRect(window, out bounds)) return false;
        var area = Area(node, 0);
        return area.Right - area.Left > (bounds.Right - bounds.Left) / 2 &&
            area.Bottom - area.Top > (bounds.Bottom - bounds.Top) / 2;
    }

    static string ShapeAt(IntPtr window, IAccessible node, int child, Point point, List<object> objects) {
        bool overText = false;
        string fallback = null;
        for (int i = 0; i < 8; i++) {
            int role = Convert.ToInt32(node.get_accRole(child));
            if (i == 0 && role == StaticRole && child == 0) {
                overText = Area(node, 0).Contains(point);
                if ((Convert.ToInt32(node.get_accState(0)) & Linked) != 0) fallback = "pointer";
            }
            string shape = Role(node, child, role, overText);
            if (shape == "pointer" && (role == GroupRole || role == DocumentRole) && CoversWindow(node, window)) return fallback;
            if (shape == "text" && overText && (role == GroupRole || role == ListItemRole)) fallback = shape;
            else if (shape != null || child != 0) return shape;
            if (role != GraphicRole && role != StaticRole && role != TextRole && role != GroupRole && role != ListItemRole && role != PaneRole && role != ClientRole) break;
            var parent = node.accParent as IAccessible;
            if (parent == null) break;
            objects.Add(parent);
            if (parent == node) break;
            node = parent;
        }
        return fallback;
    }

    static string ControlAt(IAccessible node, int role, Point point, List<object> objects, int depth) {
        if (lookupTime.ElapsedMilliseconds >= FallbackBudgetMs) return null;
        int count = node.accChildCount;
        if (count < 1 || count > (role == TabListRole ? 32 : 16)) return null;
        for (int i = 1; i <= count; i++) {
            if (lookupTime.ElapsedMilliseconds >= FallbackBudgetMs) break;
            var item = node.get_accChild(i) as IAccessible;
            if (item == null) continue;
            objects.Add(item);
            if (!Area(item, 0).Contains(point) || (Convert.ToInt32(item.get_accState(0)) & Invisible) != 0) continue;
            int kind = Convert.ToInt32(item.get_accRole(0));
            if (kind == TabListRole || kind == GroupRole) {
                if (depth == 0 || item == node) return null;
                return ControlAt(item, kind, point, objects, depth - 1);
            }
            if (kind == TabRole || kind == ButtonRole || kind == LinkRole || kind == CheckRole || kind == RadioRole ||
                kind == MenuItemRole || kind == MenuButtonRole || kind == DropDownButtonRole || kind == DropDownGridRole) return Role(item, 0, kind);
        }
        return null;
    }

    static string AccessibleShape(IntPtr window, Point point) {
        IAccessible root;
        Guid iid = typeof(IAccessible).GUID;
        if (AccessibleObjectFromWindow(window, ClientObject, ref iid, out root) != 0 || root == null) return null;
        var objects = new List<object> { root };
        try {
            int child;
            var node = Hit(root, point, objects, out child);
            int role = child == 0 ? Convert.ToInt32(node.get_accRole(0)) : 0;
            bool group = role == GroupRole;
            if (group) {
                var resize = PaneShape(window, root, node, point, objects);
                if (resize != null) return resize;
            }
            var shape = ShapeAt(window, node, child, point, objects);
            if (shape == null && (role == TabListRole || role == DocumentRole)) return ControlAt(node, role, point, objects, 2);
            if (shape != null || !group || lookupTime.ElapsedMilliseconds >= FallbackBudgetMs) return shape;
            var retry = Hit(root, point, objects, out child);
            if (retry == node && child == 0) return ControlAt(node, GroupRole, point, objects, 1);
            if (child == 0 && Convert.ToInt32(retry.get_accRole(0)) == GroupRole) {
                var resize = PaneShape(window, root, retry, point, objects);
                if (resize != null) return resize;
                return ShapeAt(window, retry, child, point, objects) ?? ControlAt(retry, GroupRole, point, objects, 1);
            }
            return ShapeAt(window, retry, child, point, objects);
        } finally {
            foreach (object obj in objects) if (Marshal.IsComObject(obj)) Marshal.ReleaseComObject(obj);
        }
    }

    static string Lookup(IntPtr panel, int x, int y) {
        lookupTime.Restart();
        uint pid;
        Rect bounds;
        if (x < 0 || y < 0 || x >= 100000 || y >= 100000 || GetWindowThreadProcessId(panel, out pid) == 0 || pid != owner ||
            !IsWindowVisible(panel) || IsIconic(panel) || !GetClientRect(panel, out bounds) || (GetWindowLongW(panel, ExtendedStyle) & Transparent) != 0) return "default";
        if (bounds.Right <= 0 || bounds.Bottom <= 0) return "default";
        Point point = new Point { X = Math.Min(x, bounds.Right - 1), Y = Math.Min(y, bounds.Bottom - 1) };
        if (!ClientToScreen(panel, ref point)) return "default";
        string frame;
        IntPtr target = Behind(panel, point, out frame);
        if (frame != null) return frame;
        if (target == IntPtr.Zero) return "default";
        var buffer = new StringBuilder(128);
        GetClassName(target, buffer, buffer.Capacity);
        var type = buffer.ToString();
        if (type.StartsWith("Chrome_WidgetWin_", StringComparison.Ordinal)) {
            IntPtr render = IntPtr.Zero;
            for (int i = 0; i < 16; i++) {
                render = FindWindowEx(target, render, "Chrome_RenderWidgetHostHWND", null);
                if (render == IntPtr.Zero) break;
                if (!GetWindowRect(render, out bounds) || !bounds.Contains(point)) continue;
                if (target != lastBrowser) {
                    AccessibleShape(target, point);
                    lastBrowser = target;
                }
                return AccessibleShape(render, point) ?? "default";
            }
        }
        if (type.Equals("Edit", StringComparison.OrdinalIgnoreCase) || type.StartsWith("RichEdit", StringComparison.OrdinalIgnoreCase)) return "text";
        string shape;
        if (shapes.TryGetValue(GetClassLongPtrW(target, ClassCursor), out shape)) return shape;
        return AccessibleShape(target, point) ?? "default";
    }

    [STAThread]
    static void Main(string[] args) {
        if (args.Length != 1 || !uint.TryParse(args[0], out owner)) return;
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        Register(32513, "text");
        Register(32649, "pointer");
        Register(32515, "crosshair");
        Register(32644, "ew-resize");
        Register(32645, "ns-resize");
        Register(32642, "nwse-resize");
        Register(32643, "nesw-resize");
        Register(32646, "move");
        string line;
        while ((line = Console.ReadLine()) != null) {
            string shape = "default";
            try {
                string[] fields = line.Split(' ');
                if (fields.Length == 3) shape = Lookup(new IntPtr(long.Parse(fields[0])), int.Parse(fields[1]), int.Parse(fields[2]));
            } catch (COMException) {
            } catch (ArgumentException) {
            } catch (InvalidCastException) {
            } catch (FormatException) {
            } catch (OverflowException) {
            }
            Console.WriteLine(shape);
        }
    }
}
