using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

internal sealed class StartupCover : Form
{
    private static readonly Color Paper = Color.FromArgb(12, 11, 11);
    private static readonly Color Gold = Color.FromArgb(228, 188, 119);
    private readonly Button dismissButton = new Button();
    private readonly Timer revealTimer = new Timer();
    private readonly Stopwatch revealTime = new Stopwatch();
    private readonly bool animateReveal;
    private string status = "正在启动 DSH";

    internal StartupCover(Screen monitor)
    {
        animateReveal = SystemInformation.UIEffectsEnabled && SystemInformation.IsMenuAnimationEnabled &&
            !SystemInformation.HighContrast;
        Text = "终末回响";
        AccessibleName = Text;
        AccessibleDescription = status;
        BackColor = Paper;
        DoubleBuffered = true;
        ResizeRedraw = true;
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        ShowInTaskbar = false;
        TopMost = true;
        Bounds = monitor.Bounds;

        dismissButton.Text = "关闭   Esc";
        dismissButton.AccessibleName = "关闭启动画面";
        dismissButton.FlatStyle = FlatStyle.Flat;
        dismissButton.BackColor = Color.FromArgb(28, 25, 22);
        dismissButton.ForeColor = Color.FromArgb(242, 226, 196);
        dismissButton.FlatAppearance.BorderColor = Color.FromArgb(108, 95, 73);
        dismissButton.FlatAppearance.MouseOverBackColor = Color.FromArgb(58, 49, 35);
        dismissButton.Click += delegate { Close(); };
        Controls.Add(dismissButton);

        revealTimer.Interval = 32;
        revealTimer.Tick += delegate {
            if (revealTime.ElapsedMilliseconds >= 720)
            {
                revealTimer.Stop();
                revealTime.Stop();
            }
            Invalidate();
        };
    }

    // Like Show() and Close(), update status on the owning UI thread.
    internal void SetStatus(string text)
    {
        if (String.IsNullOrWhiteSpace(text) || text == status) return;
        status = text;
        AccessibleDescription = text;
        if (IsHandleCreated)
        {
            AccessibilityNotifyClients(AccessibleEvents.DescriptionChange, -1);
            Invalidate();
        }
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        PerformLayout();
        if (animateReveal)
        {
            revealTime.Start();
            revealTimer.Start();
        }
    }

    protected override void OnLayout(LayoutEventArgs e)
    {
        base.OnLayout(e);
        if (dismissButton == null || !IsHandleCreated) return;
        using (Graphics graphics = CreateGraphics())
        {
            float scale = graphics.DpiX / 96f;
            int margin = (int)Math.Round(18 * scale);
            int width = (int)Math.Round(88 * scale);
            dismissButton.SetBounds(Math.Max(0, ClientSize.Width - width - margin), margin,
                width, (int)Math.Round(36 * scale));
        }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        Graphics g = e.Graphics;
        int width = ClientSize.Width, height = ClientSize.Height;
        if (width < 2 || height < 2) return;
        float scale = g.DpiX / 96f;
        float cx = width * .5f, cy = height * .47f;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        using (GraphicsPath field = new GraphicsPath())
        {
            field.AddEllipse(-width * .2f, -height * .16f, width * 1.4f, height * 1.32f);
            using (PathGradientBrush light = new PathGradientBrush(field))
            {
                light.CenterPoint = new PointF(cx, cy);
                light.CenterColor = Color.FromArgb(36, 32, 26);
                light.SurroundColors = new[] { Paper };
                g.FillRectangle(light, ClientRectangle);
            }
        }

        float progress = animateReveal ? Math.Min(1f, revealTime.ElapsedMilliseconds / 720f) : 1f;
        float sweep = 360f * (1f - (1f - progress) * (1f - progress));
        float radius = Math.Min(width * .42f, height * .60f);
        GraphicsState original = g.Save();
        g.TranslateTransform(cx, cy);
        g.RotateTransform(-19.5f);
        for (int i = 0; i < 3; i++)
        {
            float rx = radius * (1f - .047f * i);
            float ry = rx * (.265f + .018f * i);
            using (Pen ink = new Pen(Color.FromArgb(i == 0 ? 145 : 55, Gold), Math.Max(1f, scale)))
                g.DrawArc(ink, -rx, -ry, 2 * rx, 2 * ry, -36f, Math.Max(.1f, sweep));
            g.RotateTransform(1f);
        }
        g.Restore(original);

        const TextFormatFlags align = TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter |
            TextFormatFlags.SingleLine | TextFormatFlags.NoPrefix | TextFormatFlags.EndEllipsis;
        float titleSize = Math.Min(60f * scale, Math.Min(width * .13f, height * .14f));
        int titleHeight = Math.Max(1, (int)(titleSize * 1.5f));
        int titleTop = (int)cy - titleHeight / 2;
        using (Font title = new Font("Microsoft YaHei UI", Math.Max(1f, titleSize), FontStyle.Bold, GraphicsUnit.Pixel))
        using (Font detail = new Font("Microsoft YaHei UI", Math.Max(1f, Math.Min(15f * scale, width / 16f)), FontStyle.Regular, GraphicsUnit.Pixel))
        {
            TextRenderer.DrawText(g, Text, title, new Rectangle(0, titleTop, width, titleHeight),
                Color.FromArgb(247, 237, 215), align);
            TextRenderer.DrawText(g, status, detail, new Rectangle(0, titleTop + titleHeight,
                width, Math.Max(1, (int)(36 * scale))), Gold, align);
        }
    }

    protected override bool ProcessCmdKey(ref Message message, Keys keyData)
    {
        if (keyData != Keys.Escape && keyData != (Keys.Alt | Keys.F4))
            return base.ProcessCmdKey(ref message, keyData);
        Close();
        return true;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) revealTimer.Dispose();
        base.Dispose(disposing);
    }
}
