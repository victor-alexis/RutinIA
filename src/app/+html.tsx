import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
        />

        {/* PWA / iOS Web App Meta Tags */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        <meta name="apple-mobile-web-app-title" content="Rutinia" />
        <meta name="theme-color" content="#080A0F" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#080A0F" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#080A0F" />

        {/* Iconos de pantalla de inicio para iOS (iPhone) y Web */}
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon.png" />
        <link rel="shortcut icon" href="/favicon.png" />
        <link rel="manifest" href="/manifest.webmanifest" />

        {/* Google Fonts - Outfit */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />

        {/* Google Fonts - Bodoni Moda (saludo editorial del home) */}
        <link
          href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,700&display=swap"
          rel="stylesheet"
        />

        {/* Ionicons & Base Web Styles */}
        <style dangerouslySetInnerHTML={{ __html: `
          * {
            box-sizing: border-box;
            -webkit-font-smoothing: antialiased;
            -moz-osx-font-smoothing: grayscale;
          }

          :root {
            color-scheme: dark;
            --sat: env(safe-area-inset-top, 0px);
            --sab: env(safe-area-inset-bottom, 0px);
            --sal: env(safe-area-inset-left, 0px);
            --sar: env(safe-area-inset-right, 0px);
          }

          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            background: linear-gradient(to bottom, #080A0F calc(100% - 90px), #0B0D13 calc(100% - 64px), #0B0D13 100%);
            background-color: #0B0D13;
            color: #F9FAFB;
            overflow: hidden !important;
            overscroll-behavior: none !important;
            -webkit-overscroll-behavior: none !important;
            touch-action: pan-x pan-y;
            -webkit-user-select: none;
            user-select: none;
          }

          #root {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            width: 100%;
            height: 100%;
            display: flex;
            flex-direction: column;
            background: linear-gradient(to bottom, #080A0F calc(100% - 90px), #0B0D13 calc(100% - 64px), #0B0D13 100%);
            background-color: #080A0F;
            overflow: hidden !important;
            overscroll-behavior: none !important;
            -webkit-overscroll-behavior: none !important;
          }

          /* Aplicar Outfit por defecto a todo texto en la web salvo Ionicons */
          div, span, p, label, select, textarea {
            font-family: 'Outfit', 'Outfit_400Regular', -apple-system, BlinkMacSystemFont, sans-serif;
          }

          /* Prevent iOS Safari auto-zoom on focus: must be at least 16px */
          input, textarea, select, button {
            font-family: 'Outfit', 'Outfit_400Regular', -apple-system, BlinkMacSystemFont, sans-serif;
            font-size: 16px !important;
            -webkit-user-select: text !important;
            user-select: text !important;
          }

          /* Garantizar que no haya scroll horizontal accidental */
          * {
            max-width: 100%;
          }

          /* Inversión estética para GIFs y miniaturas anatómicas de ejercicios (Dark Mode) */
          img[src*="JahelCuadrado"],
          img[src*="ExerciseGymGifsDB"],
          img[src*="exercises"],
          img[src*=".thumb.webp"],
          img[src*=".gif"] {
            filter: invert(1) contrast(1.1) brightness(0.96) !important;
            -webkit-filter: invert(1) contrast(1.1) brightness(0.96) !important;
            background-color: transparent !important;
          }

          /* Uiverse one-div glow card */
          .uiverse-one-div-glow {
            background-color: rgb(15, 15, 15) !important;
            border-radius: 20px !important;
            box-shadow: 0 0 50px 0px rgba(255, 255, 255, 0.7), inset 0 0 90px 0px rgba(255, 255, 255, 0.45) !important;
            color: white !important;
            transition: 1.5s !important;
          }

          /* ReactBits ShinyText Official CSS */
          .shiny-text {
            position: relative !important;
            display: inline-block !important;
            background-repeat: no-repeat !important;
            background-size: 100% 100% !important;
            -webkit-background-clip: text !important;
            background-clip: text !important;
            -webkit-text-fill-color: transparent !important;
          }

          .shiny-text__glow {
            position: absolute !important;
            inset: 0 !important;
            background-repeat: no-repeat !important;
            background-size: 100% 100% !important;
            -webkit-background-clip: text !important;
            background-clip: text !important;
            filter: blur(0.14em) !important;
            pointer-events: none !important;
            user-select: none !important;
          }
        ` }} />

        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
