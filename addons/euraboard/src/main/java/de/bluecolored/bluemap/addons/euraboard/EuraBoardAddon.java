/*
 * This file is part of BlueMap, licensed under the MIT License (MIT).
 *
 * Copyright (c) Blue (Lukas Rieger) <https://bluecolored.de>
 * Copyright (c) contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
package de.bluecolored.bluemap.addons.euraboard;

import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Optional;
import java.util.function.Consumer;

public class EuraBoardAddon implements Runnable {

    private static final String ADDON_PATH = "addons/euraboard";

    @Override
    public void run() {
        try {
            Object api = getBlueMapApiInstance();
            if (api != null) {
                initialize(api);
                return;
            }

            registerOnEnableCallback();
        } catch (Exception ex) {
            throw new RuntimeException("Failed to initialize EuraBoard BlueMap addon", ex);
        }
    }

    private Object getBlueMapApiInstance() throws Exception {
        Class<?> apiClass = Class.forName("de.bluecolored.bluemap.api.BlueMapAPI");
        try {
            Method getInstance = apiClass.getMethod("getInstance");
            Object value = getInstance.invoke(null);
            if (value instanceof Optional<?> optional) {
                return optional.orElse(null);
            }
            return value;
        } catch (NoSuchMethodException ignored) {
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private void registerOnEnableCallback() throws Exception {
        Class<?> apiClass = Class.forName("de.bluecolored.bluemap.api.BlueMapAPI");
        Method onEnable = apiClass.getMethod("onEnable", Consumer.class);
        onEnable.invoke(null, (Consumer<Object>) this::initializeUnchecked);
    }

    private void initializeUnchecked(Object api) {
        try {
            initialize(api);
        } catch (Exception ex) {
            throw new RuntimeException(ex);
        }
    }

    private synchronized void initialize(Object api) throws Exception {
        Object webApp = api.getClass().getMethod("getWebApp").invoke(api);
        Path webRoot = (Path) webApp.getClass().getMethod("getWebRoot").invoke(webApp);
        Path addonRoot = webRoot.resolve(ADDON_PATH);

        Files.createDirectories(addonRoot);

        copyResourceIfChanged("web/euraboard-bridge.js", addonRoot.resolve("euraboard-bridge.js"));
        copyResourceIfChanged("web/euraboard-map.css", addonRoot.resolve("euraboard-map.css"));
        copyResourceIfChanged("web/euraboard.config.json", addonRoot.resolve("euraboard.config.json"));
        copyResourceIfChanged("web/properties.json", addonRoot.resolve("properties.json"));
        copyResourceIfChanged("web/demo-host.html", addonRoot.resolve("demo-host.html"));
        copyResourceIfChanged("web/demo-host.css", addonRoot.resolve("demo-host.css"));
        copyResourceIfChanged("web/demo-host.js", addonRoot.resolve("demo-host.js"));

        webApp.getClass().getMethod("registerScript", String.class)
                .invoke(webApp, ADDON_PATH + "/euraboard-bridge.js");
        webApp.getClass().getMethod("registerStyle", String.class)
                .invoke(webApp, ADDON_PATH + "/euraboard-map.css");
    }

    private void copyResourceIfChanged(String resourcePath, Path outputPath) throws IOException {
        try (InputStream in = getClass().getClassLoader().getResourceAsStream(resourcePath)) {
            if (in == null) throw new IOException("Missing addon resource: " + resourcePath);
            byte[] resourceBytes = in.readAllBytes();
            if (Files.exists(outputPath) && Arrays.equals(resourceBytes, Files.readAllBytes(outputPath))) return;

            Files.createDirectories(outputPath.getParent());
            Files.write(outputPath, resourceBytes);
        }
    }

}
