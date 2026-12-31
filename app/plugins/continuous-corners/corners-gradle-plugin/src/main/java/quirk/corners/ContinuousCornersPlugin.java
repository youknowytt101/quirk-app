package quirk.corners;

import com.android.build.api.instrumentation.FramesComputationMode;
import com.android.build.api.instrumentation.InstrumentationScope;
import com.android.build.api.variant.AndroidComponentsExtension;
import java.io.File;
import kotlin.Unit;
import org.gradle.api.Plugin;
import org.gradle.api.Project;

/**
 * 本版自有。连续圆角的构建期插件，给 app 模块：
 * 1. 加上运行时类 com.uniiapp.quirk.corners.ContinuousCorners 的源码目录（plugins/continuous-corners/android/src/main/java）；
 * 2. 注册字节码改写 ContinuousCornersTransform，作用于依赖库（InstrumentationScope.ALL）。
 */
public class ContinuousCornersPlugin implements Plugin<Project> {
  @Override
  public void apply(Project project) {
    project.getPluginManager().withPlugin("com.android.application", applied -> {
      // rootDir 是 app/android；运行时源码在 app/plugins/continuous-corners/android
      File runtimeSources = new File(project.getRootDir(), "../plugins/continuous-corners/android/src/main/java");
      AndroidComponentsExtension<?, ?, ?> components = project.getExtensions().getByType(AndroidComponentsExtension.class);
      components.onVariants(components.selector().all(), variant -> {
        variant.getSources().getJava().addStaticSourceDirectory(runtimeSources.getAbsolutePath());
        variant.getInstrumentation().transformClassesWith(
            ContinuousCornersTransform.class, InstrumentationScope.ALL, params -> Unit.INSTANCE);
        variant.getInstrumentation().setAsmFramesComputationMode(FramesComputationMode.COPY_FRAMES);
      });
    });
  }
}
