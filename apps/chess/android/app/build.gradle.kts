plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "br.com.mariaopenchess.chess"
    compileSdk = 34

    defaultConfig {
        applicationId = "br.com.mariaopenchess.chess"
        minSdk = 31            // Android 12
        targetSdk = 34
        versionCode = 31
        versionName = "0.3.7"
    }

    buildTypes {
        release { isMinifyEnabled = false }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

// Copia a interface e os módulos JS do cliente para os assets, a partir dos arquivos-fonte do projeto.
// Assim o cliente Android e o desktop usam exatamente os mesmos arquivos.
val copyWebAssets by tasks.registering(Copy::class) {
    from("../../web") { into("web") }
    from("../../src/core") { into("lib/core") }
    from("../../src/net") { into("lib/net") }
    from("../../../../packages/shared") {
        include("protocol.js", "discovery.js")
        into("shared")
    }
    into("src/main/assets")
}
tasks.named("preBuild") { dependsOn(copyWebAssets) }
