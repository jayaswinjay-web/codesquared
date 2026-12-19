/* CODE SQUARED — mini Swing-style GUI shim for Java programs.
 *
 * TeaVM (the in-browser Java runtime) has no AWT/Swing, so this file holds
 * a small default-package framework (JFrame, JPanel, JLabel, JButton,
 * JTextField, ActionListener) that app.js prepends to GUI programs.
 * Widget creation/configuration is emitted to stdout as [[GUI]]{json}
 * lines, which the page renders as real HTML widgets in Visual output.
 * JFrame.setVisible(true) runs an event loop reading JSON event lines
 * from stdin; the page replays the accumulated event log on each click
 * (see app.js runJavaGuiProgram).
 */
window.JAVA_GUI_SHIM = String.raw`
import java.util.ArrayList;
import java.util.NoSuchElementException;
import java.util.Scanner;

class GuiWidget {
    static int nextId = 1;
    static ArrayList<GuiWidget> registry = new ArrayList<GuiWidget>();
    static Scanner stdinScanner = null;
    static ArrayList<String> pendingLines = new ArrayList<String>();
    final int guiId;
    GuiWidget parent = null;
    GuiWidget() {
        guiId = nextId++;
        registry.add(this);
    }
    static String esc(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\\') b.append("\\\\");
            else if (c == '"') b.append("\\\"");
            else if (c == '\n') b.append("\\n");
            else if (c == '\r') b.append("\\r");
            else if (c == '\t') b.append("\\t");
            else b.append(c);
        }
        return b.toString();
    }
    static void emit(String json) {
        System.out.println("[[GUI]]" + json);
    }
    static GuiWidget byId(int id) {
        for (int i = 0; i < registry.size(); i++) {
            GuiWidget w = registry.get(i);
            if (w.guiId == id) return w;
        }
        return null;
    }
    static Scanner scanner() {
        if (stdinScanner == null) stdinScanner = new Scanner(System.in);
        return stdinScanner;
    }
    static String readEventLine() {
        if (!pendingLines.isEmpty()) return pendingLines.remove(0);
        try { return scanner().nextLine(); } catch (NoSuchElementException e) { return null; }
    }
    static String parseStr(String json, String key) {
        String pat = "\"" + key + "\"";
        int i = json.indexOf(pat);
        if (i < 0) return null;
        int colon = json.indexOf(':', i + pat.length());
        if (colon < 0) return null;
        int q = json.indexOf('"', colon);
        if (q < 0) return null;
        StringBuilder b = new StringBuilder();
        for (int p = q + 1; p < json.length(); p++) {
            char c = json.charAt(p);
            if (c == '\\' && p + 1 < json.length()) {
                char n = json.charAt(++p);
                if (n == 'n') b.append('\n');
                else if (n == 'r') b.append('\r');
                else if (n == 't') b.append('\t');
                else if (n == 'u' && p + 4 < json.length()) {
                    int code = 0;
                    boolean ok = true;
                    for (int k = 1; k <= 4; k++) {
                        int d = Character.digit(json.charAt(p + k), 16);
                        if (d < 0) { ok = false; break; }
                        code = code * 16 + d;
                    }
                    if (ok) { p += 4; b.append((char) code); }
                    else b.append('u');
                }
                else b.append(n);
            } else if (c == '"') {
                break;
            } else {
                b.append(c);
            }
        }
        return b.toString();
    }
    static int parseIntVal(String json, String key) {
        String pat = "\"" + key + "\"";
        int i = json.indexOf(pat);
        if (i < 0) return -1;
        int colon = json.indexOf(':', i + pat.length());
        if (colon < 0) return -1;
        int p = colon + 1;
        while (p < json.length() && json.charAt(p) == ' ') p++;
        int start = p;
        if (p < json.length() && json.charAt(p) == '-') p++;
        while (p < json.length() && Character.isDigit(json.charAt(p))) p++;
        if (start == p) return -1;
        try { return Integer.parseInt(json.substring(start, p)); } catch (Exception e) { return -1; }
    }
    void handleEvent(String event, String value) {}
    public void setBackground(Color c) {
        if (c != null) emit("{\"op\":\"config\",\"id\":" + guiId + ",\"bg\":\"" + c.css() + "\"}");
    }
    public void setEnabled(boolean en) {
        emit("{\"op\":\"config\",\"id\":" + guiId + ",\"enabled\":" + en + "}");
    }
    public void setLayout(Object o) {}
    public void setFont(Font f) {}
}

class ActionEvent {
    private final Object source;
    private final String command;
    ActionEvent(Object source, String command) {
        this.source = source;
        this.command = command;
    }
    public Object getSource() { return source; }
    public String getActionCommand() { return command; }
    public int getID() { return 1001; }
}

interface ActionListener {
    void actionPerformed(ActionEvent e);
}

class GuiContainer extends GuiWidget {
    GuiContainer() {}
    public void add(GuiWidget child) {
        child.parent = this;
        emit("{\"op\":\"add\",\"id\":" + child.guiId + ",\"master\":" + guiId + "}");
    }
    public void add(GuiWidget child, String constraint) { add(child); }
    public void add(GuiWidget child, Object constraint) { add(child); }
    public void remove(GuiWidget child) {}
}

class JFrame extends GuiContainer {
    public static final int EXIT_ON_CLOSE = 3;
    public static final int DISPOSE_ON_CLOSE = 2;
    public static final int HIDE_ON_CLOSE = 1;
    public static final int DO_NOTHING_ON_CLOSE = 0;
    String title = "";
    int defaultCloseOperation = DISPOSE_ON_CLOSE;
    boolean disposed = false;
    public JFrame() {
        super();
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"frame\",\"master\":0,\"text\":\"\"}");
    }
    public JFrame(String title) {
        super();
        this.title = title;
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"frame\",\"master\":0,\"text\":\"" + esc(title) + "\"}");
    }
    public void setTitle(String t) {
        title = t;
        emit("{\"op\":\"title\",\"id\":" + guiId + ",\"text\":\"" + esc(t) + "\"}");
    }
    public String getTitle() { return title; }
    public void setSize(int w, int h) {}
    public void setSize(Dimension d) {}
    public void setMinimumSize(Dimension d) {}
    public void setResizable(boolean r) {}
    public void pack() {}
    public GuiContainer getContentPane() { return this; }
    public void setDefaultCloseOperation(int op) { defaultCloseOperation = op; }
    public void setLocationRelativeTo(Object o) {}
    public void setVisible(boolean v) { if (v) runLoop(); }
    public void dispose() { disposed = true; }
    void runLoop() {
        while (!disposed) {
            String line = readEventLine();
            if (line == null) break;
            String ev = parseStr(line, "event");
            if (ev == null) continue;
            if (ev.equals("close")) { disposed = true; break; }
            int id = parseIntVal(line, "id");
            GuiWidget w = byId(id);
            if (w != null) w.handleEvent(ev, parseStr(line, "value"));
        }
        emit(disposed
            ? "{\"op\":\"ended\",\"id\":" + guiId + "}"
            : "{\"op\":\"ready\",\"id\":" + guiId + "}");
    }
}

class JPanel extends GuiContainer {
    public JPanel() {
        super();
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"panel\",\"master\":0,\"text\":\"\"}");
    }
}

class JLabel extends GuiWidget {
    String text = "";
    public JLabel() {
        super();
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"label\",\"master\":0,\"text\":\"\"}");
    }
    public JLabel(String text) {
        super();
        this.text = text;
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"label\",\"master\":0,\"text\":\"" + esc(text) + "\"}");
    }
    public JLabel(String text, int align) {
        super();
        this.text = text;
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"label\",\"master\":0,\"text\":\"" + esc(text) + "\"}");
    }
    public void setText(String t) {
        text = t;
        emit("{\"op\":\"config\",\"id\":" + guiId + ",\"kind\":\"label\",\"text\":\"" + esc(t) + "\"}");
    }
    public String getText() { return text; }
}

class JButton extends GuiWidget {
    String text = "";
    ArrayList<ActionListener> listeners = new ArrayList<ActionListener>();
    public JButton() {
        super();
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"button\",\"master\":0,\"text\":\"\"}");
    }
    public JButton(String text) {
        super();
        this.text = text;
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"button\",\"master\":0,\"text\":\"" + esc(text) + "\"}");
    }
    public void setText(String t) {
        text = t;
        emit("{\"op\":\"config\",\"id\":" + guiId + ",\"kind\":\"button\",\"text\":\"" + esc(t) + "\"}");
    }
    public String getText() { return text; }
    public void addActionListener(ActionListener l) { listeners.add(l); }
    void handleEvent(String ev, String val) {
        if (ev.equals("click")) {
            ActionEvent e = new ActionEvent(this, text);
            for (int i = 0; i < listeners.size(); i++) listeners.get(i).actionPerformed(e);
        }
    }
}

class JTextField extends GuiWidget {
    String text = "";
    ArrayList<ActionListener> listeners = new ArrayList<ActionListener>();
    public JTextField() {
        super();
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"entry\",\"master\":0,\"text\":\"\"}");
    }
    public JTextField(String text) {
        super();
        this.text = text;
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"entry\",\"master\":0,\"text\":\"" + esc(text) + "\"}");
    }
    public JTextField(int cols) {
        super();
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"entry\",\"master\":0,\"text\":\"\"}");
    }
    public JTextField(String text, int cols) {
        super();
        this.text = text;
        emit("{\"op\":\"create\",\"id\":" + guiId + ",\"kind\":\"entry\",\"master\":0,\"text\":\"" + esc(text) + "\"}");
    }
    public String getText() { return text; }
    public void setText(String t) {
        text = t;
        emit("{\"op\":\"config\",\"id\":" + guiId + ",\"kind\":\"entry\",\"text\":\"" + esc(t) + "\"}");
    }
    public void addActionListener(ActionListener l) { listeners.add(l); }
    void handleEvent(String ev, String val) {
        if (val != null) text = val;
        if (ev.equals("return")) {
            ActionEvent e = new ActionEvent(this, text);
            for (int i = 0; i < listeners.size(); i++) listeners.get(i).actionPerformed(e);
        }
    }
}

class Color {
    final int r;
    final int g;
    final int b;
    public static final Color BLACK = new Color(0, 0, 0);
    public static final Color WHITE = new Color(255, 255, 255);
    public static final Color RED = new Color(255, 0, 0);
    public static final Color GREEN = new Color(0, 200, 0);
    public static final Color BLUE = new Color(0, 0, 255);
    public static final Color YELLOW = new Color(255, 255, 0);
    public static final Color ORANGE = new Color(255, 165, 0);
    public static final Color PINK = new Color(255, 175, 175);
    public static final Color GRAY = new Color(128, 128, 128);
    public static final Color CYAN = new Color(0, 255, 255);
    public static final Color MAGENTA = new Color(255, 0, 255);
    public Color(int r, int g, int b) {
        this.r = r;
        this.g = g;
        this.b = b;
    }
    public Color(int rgb) {
        this.r = (rgb >> 16) & 255;
        this.g = (rgb >> 8) & 255;
        this.b = rgb & 255;
    }
    public int getRed() { return r; }
    public int getGreen() { return g; }
    public int getBlue() { return b; }
    public int getRGB() { return (r << 16) | (g << 8) | b; }
    String css() {
        String h = Integer.toHexString((r << 16) | (g << 8) | b);
        while (h.length() < 6) h = "0" + h;
        return "#" + h;
    }
}

class Font {
    public static final int PLAIN = 0;
    public static final int BOLD = 1;
    public static final int ITALIC = 2;
    public Font(String name, int style, int size) {}
}

class Dimension {
    public int width;
    public int height;
    public Dimension(int w, int h) { width = w; height = h; }
}

class BorderLayout {
    public static final String NORTH = "North";
    public static final String SOUTH = "South";
    public static final String EAST = "East";
    public static final String WEST = "West";
    public static final String CENTER = "Center";
    public BorderLayout() {}
}

class FlowLayout {
    public FlowLayout() {}
    public FlowLayout(int align) {}
}

class GridLayout {
    public GridLayout() {}
    public GridLayout(int rows, int cols) {}
}

class JOptionPane {
    public static final int YES_OPTION = 0;
    public static final int NO_OPTION = 1;
    public static final int OK_OPTION = 0;
    public static final int CANCEL_OPTION = 2;
    public static final int ERROR_MESSAGE = 0;
    public static final int INFORMATION_MESSAGE = 1;
    public static final int WARNING_MESSAGE = 2;
    public static final int QUESTION_MESSAGE = 3;
    public static final int PLAIN_MESSAGE = -1;
    public static void showMessageDialog(Object parent, String message) {
        showMessageDialog(parent, message, "Message", INFORMATION_MESSAGE);
    }
    public static void showMessageDialog(Object parent, String message, String title, int type) {
        GuiWidget.emit("{\"op\":\"msg\",\"kind\":\"info\",\"title\":\"" + GuiWidget.esc(title) + "\",\"text\":\"" + GuiWidget.esc(message) + "\",\"buttons\":[\"OK\"]}");
    }
    public static int showConfirmDialog(Object parent, String message) {
        return showConfirmDialog(parent, message, "Select an Option", QUESTION_MESSAGE);
    }
    public static int showConfirmDialog(Object parent, String message, String title, int type) {
        String line = GuiWidget.readEventLine();
        if (line != null) {
            String ev = GuiWidget.parseStr(line, "event");
            if (ev != null && ev.equals("dialog")) {
                String v = GuiWidget.parseStr(line, "value");
                return "yes".equals(v) ? YES_OPTION : NO_OPTION;
            }
            GuiWidget.pendingLines.add(0, line);
        }
        GuiWidget.emit("{\"op\":\"msg\",\"kind\":\"confirm\",\"title\":\"" + GuiWidget.esc(title) + "\",\"text\":\"" + GuiWidget.esc(message) + "\",\"buttons\":[\"Yes\",\"No\"]}");
        return YES_OPTION;
    }
}
`;
