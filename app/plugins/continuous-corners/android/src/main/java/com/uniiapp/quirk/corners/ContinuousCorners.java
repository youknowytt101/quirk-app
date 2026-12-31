package com.uniiapp.quirk.corners;

import android.graphics.Canvas;
import android.graphics.Outline;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.os.Build;

/**
 * 本版自有（参考版没有对应模块）。连续曲率圆角（iOS cornerCurve = .continuous 的同款曲线），说明见 app/AGENTS.md「圆角」。
 *
 * <p>不直接被业务代码调用：构建时 plugins/continuous-corners/corners-gradle-plugin 把 React Native、Fresco、expo-image
 * 里对 Path.addRoundRect / Canvas.drawRoundRect / Outline.setRoundRect 的调用改写成这里同名同参数的静态方法
 * （第一个参数是原来的调用对象），所以背景、边框、overflow 裁剪、阴影轮廓、图片圆角全部走同一条曲线。
 *
 * <p>曲线：每个角 3 段三次贝塞尔，在两条边上各占 1.528665 × r（普通圆角只占 r），曲率从 0 渐升再回落，没有折痕。
 * 空间不够放下完整曲线时（r 接近短边一半），按边上剩余空间把曲线向普通圆弧插值，r = 短边一半时正好是圆 / 胶囊，
 * 和 iOS 一样：头像、胶囊按钮保持正圆。
 */
public final class ContinuousCorners {
  private ContinuousCorners() {}

  /** 完整曲线在每条边上占用的长度（单位 r）。 */
  private static final float EXTENT = 1.52866498f;

  /**
   * 单位半径的角模板，顶点在原点：a 沿进入边（离开顶点的方向），b 沿离开边。
   * 依次是：起点 (a,b)，然后 3 段三次贝塞尔各 3 个点（控制点 1、控制点 2、终点）。共 10 个点 20 个数。
   * 数值是 UIBezierPath(roundedRect:cornerRadius:) 输出的控制点。
   */
  private static final float[] CONTINUOUS = {
    1.52866498f, 0f,
    1.08849296f, 0f, 0.86840694f, 0f, 0.63149379f, 0.07491139f,
    0.37282383f, 0.16905956f, 0.16905956f, 0.37282383f, 0.07491139f, 0.63149379f,
    0f, 0.86840694f, 0f, 1.08849296f, 0f, 1.52866498f,
  };

  /** 同样布局的普通 90° 圆弧：在与连续曲线相同的两个分段角度处切成 3 段，插值时各点一一对应。 */
  private static final float[] CIRCULAR = circularTemplate();

  private static float[] circularTemplate() {
    // 圆心 (1,1)；φ 从进入边的切点 (1,0) 量起，P(φ) = (1 − sinφ, 1 − cosφ)，切向 T(φ) = (−cosφ, sinφ)。
    // 分段角取连续曲线第 1、2 段的接点 (a,b)：sinφ = 1 − a，cosφ = 1 − b
    double split = Math.atan2(1 - CONTINUOUS[6], 1 - CONTINUOUS[7]);
    double[] angles = {0, split, Math.PI / 2 - split, Math.PI / 2};
    float[] out = new float[20];
    out[0] = 1f;
    out[1] = 0f;
    for (int seg = 0; seg < 3; seg++) {
      double p = angles[seg];
      double q = angles[seg + 1];
      double k = 4.0 / 3.0 * Math.tan((q - p) / 4);
      int i = 2 + seg * 6;
      out[i] = (float) (1 - Math.sin(p) - k * Math.cos(p));
      out[i + 1] = (float) (1 - Math.cos(p) + k * Math.sin(p));
      out[i + 2] = (float) (1 - Math.sin(q) + k * Math.cos(q));
      out[i + 3] = (float) (1 - Math.cos(q) - k * Math.sin(q));
      out[i + 4] = (float) (1 - Math.sin(q));
      out[i + 5] = (float) (1 - Math.cos(q));
    }
    return out;
  }

  private static final ThreadLocal<Path> SCRATCH = ThreadLocal.withInitial(Path::new);
  private static final ThreadLocal<RectF> SCRATCH_RECT = ThreadLocal.withInitial(RectF::new);
  private static final ThreadLocal<float[]> SCRATCH_RADII = ThreadLocal.withInitial(() -> new float[8]);

  // ---- Path.addRoundRect 的 4 个重载 ----

  public static void addRoundRect(Path path, RectF rect, float[] radii, Path.Direction dir) {
    add(path, rect.left, rect.top, rect.right, rect.bottom, radii, dir);
  }

  public static void addRoundRect(Path path, RectF rect, float rx, float ry, Path.Direction dir) {
    add(path, rect.left, rect.top, rect.right, rect.bottom, uniform(rx, ry), dir);
  }

  public static void addRoundRect(
      Path path, float left, float top, float right, float bottom, float[] radii, Path.Direction dir) {
    add(path, left, top, right, bottom, radii, dir);
  }

  public static void addRoundRect(
      Path path, float left, float top, float right, float bottom, float rx, float ry, Path.Direction dir) {
    add(path, left, top, right, bottom, uniform(rx, ry), dir);
  }

  // ---- Canvas.drawRoundRect 的 2 个重载 ----

  public static void drawRoundRect(Canvas canvas, RectF rect, float rx, float ry, Paint paint) {
    drawRoundRect(canvas, rect.left, rect.top, rect.right, rect.bottom, rx, ry, paint);
  }

  public static void drawRoundRect(
      Canvas canvas, float left, float top, float right, float bottom, float rx, float ry, Paint paint) {
    if (rx <= 0 || ry <= 0) {
      canvas.drawRect(left, top, right, bottom, paint);
      return;
    }
    Path path = SCRATCH.get();
    path.reset();
    add(path, left, top, right, bottom, uniform(rx, ry), Path.Direction.CW);
    canvas.drawPath(path, paint);
  }

  // ---- Outline.setRoundRect 的 2 个重载 ----
  // 路径轮廓从 API 33 起才能用于 clipToOutline 裁剪；更低版本保留普通圆角，否则图片会失去裁剪。

  public static void setRoundRect(Outline outline, int left, int top, int right, int bottom, float radius) {
    if (Build.VERSION.SDK_INT < 33 || radius <= 0 || right <= left || bottom <= top) {
      outline.setRoundRect(left, top, right, bottom, radius);
      return;
    }
    Path path = SCRATCH.get();
    path.reset();
    add(path, left, top, right, bottom, uniform(radius, radius), Path.Direction.CW);
    outline.setPath(path);
  }

  public static void setRoundRect(Outline outline, Rect rect, float radius) {
    setRoundRect(outline, rect.left, rect.top, rect.right, rect.bottom, radius);
  }

  private static float[] uniform(float rx, float ry) {
    float[] radii = SCRATCH_RADII.get();
    for (int i = 0; i < 8; i += 2) {
      radii[i] = rx;
      radii[i + 1] = ry;
    }
    return radii;
  }

  /**
   * radii 与 Path.addRoundRect 相同：[左上 x, 左上 y, 右上 x, 右上 y, 右下 x, 右下 y, 左下 x, 左下 y]。
   */
  static void add(Path path, float l, float t, float r, float b, float[] radii, Path.Direction dir) {
    float w = r - l;
    float h = b - t;
    if (w <= 0 || h <= 0 || radii == null || radii.length < 8) {
      if (radii == null || radii.length < 8) {
        path.addRect(l, t, r, b, dir);
      } else {
        path.addRoundRect(l, t, r, b, radii, dir);
      }
      return;
    }
    float tlx = Math.max(0, radii[0]), tly = Math.max(0, radii[1]);
    float trx = Math.max(0, radii[2]), trY = Math.max(0, radii[3]);
    float brx = Math.max(0, radii[4]), bry = Math.max(0, radii[5]);
    float blx = Math.max(0, radii[6]), bly = Math.max(0, radii[7]);
    if (tlx + tly + trx + trY + brx + bry + blx + bly == 0) {
      path.addRect(l, t, r, b, dir);
      return;
    }

    // 1. 半径之和超过边长时整体等比缩小（与 Path.addRoundRect / CSS 相同）。
    float f = 1f;
    f = fit(f, w, tlx + trx);
    f = fit(f, w, blx + brx);
    f = fit(f, h, tly + bly);
    f = fit(f, h, trY + bry);
    if (f < 1f) {
      tlx *= f; tly *= f; trx *= f; trY *= f; brx *= f; bry *= f; blx *= f; bly *= f;
    }

    // 2. 每条边上剩余的空间能放下多少「多出来的 0.528665r」；不够就按比例降低平滑程度。
    float top = smoothing(w, tlx, trx);
    float bottom = smoothing(w, blx, brx);
    float left = smoothing(h, tly, bly);
    float right = smoothing(h, trY, bry);
    float sTL = Math.min(top, left);
    float sTR = Math.min(top, right);
    float sBR = Math.min(bottom, right);
    float sBL = Math.min(bottom, left);

    if (dir == Path.Direction.CW) {
      path.moveTo(l + extent(sTL) * tlx * (tly > 0 ? 1 : 0), t);
      // 右上：进入边是上边（a 向左），离开边是右边（b 向下）
      corner(path, r, t, -1, 0, trx, 0, 1, trY, sTR);
      corner(path, r, b, 0, -1, bry, -1, 0, brx, sBR);
      corner(path, l, b, 1, 0, blx, 0, -1, bly, sBL);
      corner(path, l, t, 0, 1, tly, 1, 0, tlx, sTL);
    } else {
      path.moveTo(l, t + extent(sTL) * tly * (tlx > 0 ? 1 : 0));
      corner(path, l, b, 0, -1, bly, 1, 0, blx, sBL);
      corner(path, r, b, -1, 0, brx, 0, -1, bry, sBR);
      corner(path, r, t, 0, 1, trY, -1, 0, trx, sTR);
      corner(path, l, t, 1, 0, tlx, 0, 1, tly, sTL);
    }
    path.close();
  }

  private static float fit(float f, float length, float sum) {
    return sum > length ? Math.min(f, length / sum) : f;
  }

  private static float smoothing(float length, float r1, float r2) {
    float want = (EXTENT - 1) * (r1 + r2);
    if (want <= 0) return 1f;
    float slack = length - r1 - r2;
    return Math.max(0f, Math.min(1f, slack / want));
  }

  private static float extent(float s) {
    return 1 + (EXTENT - 1) * s;
  }

  /**
   * 画一个角：顶点 (vx,vy)；(ax,ay) 是沿进入边离开顶点的单位方向，ra 是该方向的半径；(bx,by)、rb 同理对应离开边。
   * 进入边的直线画到曲线起点，再画 3 段贝塞尔。半径为 0 时直接画到顶点。
   */
  private static void corner(
      Path path, float vx, float vy, float ax, float ay, float ra, float bx, float by, float rb, float s) {
    if (ra <= 0 || rb <= 0) {
      path.lineTo(vx, vy);
      return;
    }
    float[] c = CONTINUOUS;
    float[] o = CIRCULAR;
    // 模板点 i 的 (a, b) = o + (c − o) × s
    float a0 = o[0] + (c[0] - o[0]) * s;
    float b0 = o[1] + (c[1] - o[1]) * s;
    path.lineTo(vx + ax * a0 * ra + bx * b0 * rb, vy + ay * a0 * ra + by * b0 * rb);
    for (int seg = 0; seg < 3; seg++) {
      int i = 2 + seg * 6;
      float a1 = o[i] + (c[i] - o[i]) * s;
      float b1 = o[i + 1] + (c[i + 1] - o[i + 1]) * s;
      float a2 = o[i + 2] + (c[i + 2] - o[i + 2]) * s;
      float b2 = o[i + 3] + (c[i + 3] - o[i + 3]) * s;
      float a3 = o[i + 4] + (c[i + 4] - o[i + 4]) * s;
      float b3 = o[i + 5] + (c[i + 5] - o[i + 5]) * s;
      path.cubicTo(
          vx + ax * a1 * ra + bx * b1 * rb, vy + ay * a1 * ra + by * b1 * rb,
          vx + ax * a2 * ra + bx * b2 * rb, vy + ay * a2 * ra + by * b2 * rb,
          vx + ax * a3 * ra + bx * b3 * rb, vy + ay * a3 * ra + by * b3 * rb);
    }
  }
}
