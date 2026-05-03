logger.lifecycle("""
## Building BlueMap ...
Java: ${System.getProperty("java.version")}
JVM: ${System.getProperty("java.vm.version")} (${System.getProperty("java.vendor")})
Arch: ${System.getProperty("os.arch")} 
""")

pluginManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
        maven ("https://maven.minecraftforge.net" )
        maven ("https://maven.fabricmc.net/" )
        maven ("https://maven.neoforged.net/releases" )
    }
}

rootProject.name = "bluemap"

val hasApiBuild =
    file("api/settings.gradle.kts").exists() ||
    file("api/settings.gradle").exists() ||
    file("api/build.gradle.kts").exists() ||
    file("api/build.gradle").exists()

val forceFullBuild = (gradle.startParameter.projectProperties["bluemap.fullBuild"] ?: "false").toBoolean()

if (hasApiBuild) {
    includeBuild("api")
} else {
    logger.lifecycle("Skipping optional included build ':api' because no Gradle build was found in ./api")
}

include(":addons:euraboard")
project(":addons:euraboard").projectDir = file("addons/euraboard")

if (hasApiBuild || forceFullBuild) {
    include(":core")
    include(":common")

    implementation("cli")
    implementation("fabric")
    implementation("forge")
    //implementation("neoforge")
    //implementation("paper")
    //implementation("spigot")
    //implementation("sponge")
} else {
    logger.lifecycle(
        "Configuring standalone addon build only. " +
        "Set -Pbluemap.fullBuild=true after restoring ./api if you want the full BlueMap multi-project build."
    )
}

fun implementation(name: String) {
    val project = ":$name"
    include(project)
    project(project).projectDir = file("implementations/$name")
}
