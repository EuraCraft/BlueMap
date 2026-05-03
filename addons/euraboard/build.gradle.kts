plugins {
    bluemap.java
}

java {
    toolchain.languageVersion = JavaLanguageVersion.of(17)
}

dependencies {
    implementation(libs.gson)
}

val addonPublicDir = rootProject.file("common/webapp/public/addons/euraboard")
val addonWebResourcesDir = layout.projectDirectory.dir("src/main/resources/web")
val stagedAddonDir = layout.buildDirectory.dir("euraboard-addon")

tasks.jar {
    archiveBaseName = "bluemap-euraboard-addon"
    archiveVersion = rootProject.version.toString()
}

tasks.withType<JavaCompile>().configureEach {
    options.release = 17
}

tasks.register<Sync>("syncWebappPublicAssets") {
    group = "euraboard"
    description = "Sync addon web assets into BlueMap webapp public assets for local frontend testing."

    from(addonWebResourcesDir)
    into(addonPublicDir)
}

tasks.register<Copy>("stageAddonJar") {
    group = "euraboard"
    description = "Copy the built addon jar into build/euraboard-addon for manual BlueMap installation."

    dependsOn(tasks.jar)
    from(tasks.jar)
    into(stagedAddonDir)
}

tasks.register<Zip>("packageDemoHost") {
    group = "euraboard"
    description = "Package the demo host assets for external app integration examples."

    from(addonWebResourcesDir) {
        include("demo-host.html", "demo-host.css", "demo-host.js", "euraboard.config.json", "properties.json")
    }
    archiveFileName = "euraboard-demo-host-${rootProject.version}.zip"
    destinationDirectory = stagedAddonDir.get().asFile
}

tasks.register<CopyFileTask>("release") {
    group = "publishing"
    description = "Copy the addon jar into the root BlueMap release directory."
    dependsOn(tasks.jar)

    inputFile = tasks.jar.flatMap { it.archiveFile }
    outputFile = releaseDirectory.resolve("bluemap-${rootProject.version}-euraboard-addon.jar")
}

tasks.register<CopyFileTask>("releaseDemoHost") {
    group = "publishing"
    description = "Copy the demo host zip into the root BlueMap release directory."
    dependsOn(tasks.named("packageDemoHost"))

    inputFile = tasks.named<Zip>("packageDemoHost").flatMap { it.archiveFile }
    outputFile = releaseDirectory.resolve("bluemap-${rootProject.version}-euraboard-demo-host.zip")
}
