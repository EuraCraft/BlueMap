import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

// adding this helps intellij with resolving repositories to be able to download library docs and sources
plugins {
    bluemap.base
}

val releaseBundleDirectory = layout.buildDirectory.dir("release/bluemap-${project.version}")

fun Project.releaseTaskOrNull(): TaskProvider<Task>? =
    if (tasks.names.contains("release")) tasks.named("release") else null

fun Project.namedTaskOrNull(name: String): TaskProvider<Task>? =
    if (tasks.names.contains(name)) tasks.named(name) else null

val releaseProjects = listOfNotNull(
    findProject(":common"),
    findProject(":cli"),
    findProject(":fabric"),
    findProject(":forge"),
    findProject(":paper"),
    findProject(":spigot"),
    findProject(":sponge"),
    findProject(":neoforge"),
    findProject(":addons:euraboard"),
)

tasks.register<Delete>("cleanReleaseBundle") {
    group = "publishing"
    description = "Delete the unified BlueMap release bundle directory."
    delete(releaseBundleDirectory)
}

tasks.register("releaseAll") {
    group = "publishing"
    description = "Build every available BlueMap release artifact, including the EuraBoard addon."

    releaseProjects.forEach { project ->
        project.releaseTaskOrNull()?.let { dependsOn(it) }
    }

    findProject(":addons:euraboard")?.namedTaskOrNull("releaseDemoHost")?.let { dependsOn(it) }
}

tasks.register<Sync>("assembleReleaseBundle") {
    group = "publishing"
    description = "Assemble a unified release folder with BlueMap, webapp, and EuraBoard addon artifacts."
    dependsOn("releaseAll", "cleanReleaseBundle")

    into(releaseBundleDirectory)

    from(releaseDirectory) {
        include("bluemap-${project.version}-cli.jar")
        rename { "bluemap-cli.jar" }
        into("artifacts")
    }

    from(releaseDirectory) {
        include("bluemap-${project.version}-fabric.jar")
        rename { "bluemap-fabric.jar" }
        into("artifacts")
    }

    from(releaseDirectory) {
        include("bluemap-${project.version}-forge.jar")
        rename { "bluemap-forge.jar" }
        into("artifacts")
    }

    from(releaseDirectory) {
        include("bluemap-${project.version}-paper.jar")
        rename { "bluemap-paper.jar" }
        into("artifacts")
    }

    from(releaseDirectory) {
        include("bluemap-${project.version}-webapp.zip")
        rename { "bluemap-webapp.zip" }
        into("webapp")
    }

    from(releaseDirectory) {
        include("bluemap-${project.version}-euraboard-addon.jar")
        rename { "bluemap-euraboard-addon.jar" }
        into("addons")
    }

    from(releaseDirectory) {
        include("bluemap-${project.version}-euraboard-demo-host.zip")
        rename { "euraboard-demo-host.zip" }
        into("integration")
    }

    from("addons/euraboard/src/main/resources/web") {
        include("euraboard.config.json", "properties.json")
        into("examples/euraboard")
    }
}

tasks.register("writeReleaseBundleManifest") {
    group = "publishing"
    description = "Write a manifest and installation notes into the unified release folder."
    dependsOn("assembleReleaseBundle")

    val outputFile = releaseBundleDirectory.map { it.file("RELEASE.txt") }
    outputs.file(outputFile)

    doLast {
        val bundleDir = releaseBundleDirectory.get().asFile
        val artifacts = bundleDir.walkTopDown()
            .filter { it.isFile }
            .map { it.relativeTo(bundleDir).invariantSeparatorsPath }
            .sorted()
            .toList()

        outputFile.get().asFile.writeText(
            buildString {
                appendLine("BlueMap unified release")
                appendLine("Version: ${project.version}")
                appendLine("Generated: ${OffsetDateTime.now().format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)}")
                appendLine()
                appendLine("Contents")
                artifacts.forEach { appendLine("- $it") }
                appendLine()
                appendLine("Install")
                appendLine("1. Install the platform jar from artifacts/ on your Minecraft server or runtime.")
                appendLine("2. Install the webapp zip from webapp/ if your deployment expects a packaged webapp artifact.")
                appendLine("3. Copy addons/bluemap-euraboard-addon.jar into BlueMap's config/packs directory.")
                appendLine("4. The same config/packs directory is also scanned for pack roots on this branch; keep addon jars clearly named and avoid dropping unrelated files there.")
                appendLine("5. Use integration/euraboard-demo-host.zip as the reference host app bundle.")
            }
        )
    }
}

tasks.register("unifiedRelease") {
    group = "publishing"
    description = "Build the complete BlueMap + EuraBoard unified release folder."
    dependsOn("writeReleaseBundleManifest")
}
