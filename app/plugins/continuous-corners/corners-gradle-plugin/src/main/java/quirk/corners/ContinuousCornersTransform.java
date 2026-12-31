package quirk.corners;

import com.android.build.api.instrumentation.AsmClassVisitorFactory;
import com.android.build.api.instrumentation.ClassContext;
import com.android.build.api.instrumentation.ClassData;
import com.android.build.api.instrumentation.InstrumentationParameters;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * 本版自有。把画圆角矩形的系统调用改成 ContinuousCorners 的同名静态方法（原调用对象作为第一个参数）：
 *
 * <pre>
 *   path.addRoundRect(...)      → ContinuousCorners.addRoundRect(path, ...)
 *   canvas.drawRoundRect(...)   → ContinuousCorners.drawRoundRect(canvas, ...)
 *   outline.setRoundRect(...)   → ContinuousCorners.setRoundRect(outline, ...)
 * </pre>
 *
 * 只改画界面圆角的库，其他库（系统组件、Material 等）不动。INVOKEVIRTUAL 换成 INVOKESTATIC 栈上参数完全相同，帧不用重算。
 */
public abstract class ContinuousCornersTransform implements AsmClassVisitorFactory<InstrumentationParameters.None> {
  static final String HELPER = "com/uniiapp/quirk/corners/ContinuousCorners";

  private static final String[] PACKAGES = {
    "com.facebook.react.", // View 背景 / 边框 / overflow 裁剪 / 阴影轮廓 / 文本背景
    "com.facebook.drawee.", // RN 自带 Image（Fresco）的圆角
    "com.facebook.fresco.",
    "expo.modules.image.", // expo-image 的圆角裁剪与边框
  };

  @Override
  public boolean isInstrumentable(ClassData classData) {
    String name = classData.getClassName();
    for (String prefix : PACKAGES) {
      if (name.startsWith(prefix)) return true;
    }
    return false;
  }

  @Override
  public ClassVisitor createClassVisitor(ClassContext classContext, ClassVisitor next) {
    return new ClassVisitor(Opcodes.ASM9, next) {
      @Override
      public MethodVisitor visitMethod(int access, String name, String descriptor, String signature, String[] exceptions) {
        MethodVisitor mv = super.visitMethod(access, name, descriptor, signature, exceptions);
        return new MethodVisitor(Opcodes.ASM9, mv) {
          @Override
          public void visitMethodInsn(int opcode, String owner, String method, String desc, boolean isInterface) {
            if (opcode == Opcodes.INVOKEVIRTUAL && shouldRewrite(owner, method)) {
              super.visitMethodInsn(Opcodes.INVOKESTATIC, HELPER, method, "(L" + owner + ";" + desc.substring(1), false);
              return;
            }
            super.visitMethodInsn(opcode, owner, method, desc, isInterface);
          }
        };
      }
    };
  }

  static boolean shouldRewrite(String owner, String method) {
    switch (owner) {
      case "android/graphics/Path":
        return method.equals("addRoundRect");
      case "android/graphics/Canvas":
        return method.equals("drawRoundRect");
      case "android/graphics/Outline":
        return method.equals("setRoundRect");
      default:
        return false;
    }
  }
}
