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

        {/* Google Fonts - Cinzel Decorative (marca y splash de entrada) */}
        <link
          href="https://fonts.googleapis.com/css2?family=Cinzel+Decorative:wght@400;700;900&display=swap"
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

          /* Splash de arranque: visible desde el primer byte del HTML, antes de que
             cargue el bundle de React. Mantiene la estética del emblema de Rutinia
             sin depender de fuentes de iconos ni de CanvasKit. */
          #rutinia-boot {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: flex;
            align-items: center;
            justify-content: center;
            background-color: #040507;
            background-image:
              radial-gradient(58% 42% at 50% 40%, rgba(244, 119, 50, 0.10) 0%, transparent 70%),
              radial-gradient(52% 40% at 50% 58%, rgba(194, 36, 61, 0.08) 0%, transparent 74%);
            opacity: 1;
            transition: opacity 0.6s cubic-bezier(0.4, 0, 0.2, 1);
            -webkit-tap-highlight-color: transparent;
          }
          #rutinia-boot.rb-out {
            opacity: 0;
            pointer-events: none;
          }
          #rutinia-boot .rb-stage {
            display: flex;
            flex-direction: column;
            align-items: center;
            transform: translateY(-9px);
          }
          #rutinia-boot .rb-ring {
            position: relative;
            width: 148px;
            height: 148px;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: rb-ring-in 0.9s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          #rutinia-boot .rb-halo {
            position: absolute;
            width: 332px;
            height: 332px;
            left: 50%;
            top: 50%;
            margin: -166px 0 0 -166px;
            border-radius: 50%;
            background: radial-gradient(circle, rgba(244, 119, 50, 0.34) 0%, rgba(194, 36, 61, 0.16) 42%, transparent 70%);
            animation: rb-halo 3.4s ease-in-out infinite;
            pointer-events: none;
          }
          #rutinia-boot .rb-ring-svg,
          #rutinia-boot .rb-glint-svg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
          }
          #rutinia-boot .rb-ring-svg {
            animation: rb-spin 14s linear infinite;
            filter: drop-shadow(0 0 12px rgba(244, 119, 50, 0.45));
          }
          #rutinia-boot .rb-glint-svg {
            animation: rb-spin 3.2s linear infinite;
            filter: drop-shadow(0 0 5px rgba(255, 214, 170, 0.65));
          }
          #rutinia-boot .rb-heart {
            position: relative;
            width: 52px;
            height: 52px;
            display: flex;
            align-items: center;
            justify-content: center;
            animation: rb-heart-in 0.85s 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
            filter: drop-shadow(0 0 14px rgba(255, 150, 90, 0.55));
          }
          #rutinia-boot .rb-heart svg {
            width: 100%;
            height: 100%;
            animation: rb-beat 1.9s 1.25s ease-in-out infinite;
          }
          #rutinia-boot .rb-word {
            margin-top: 34px;
            font-family: 'Cinzel Decorative', Georgia, 'Times New Roman', serif;
            font-weight: 700;
            font-size: 25px;
            line-height: 32px;
            letter-spacing: 4.5px;
            padding-left: 4.5px;
            color: #F7F3EE;
            text-shadow: 0 0 18px rgba(255, 196, 150, 0.16);
            animation: rb-rise 0.72s 0.6s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          #rutinia-boot .rb-line {
            width: 54px;
            height: 2px;
            margin: 12px 0 11px;
            border-radius: 1px;
            background: linear-gradient(90deg, transparent, #F47732, #C2243D, transparent);
            animation: rb-line-in 0.8s 0.82s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          #rutinia-boot .rb-tag {
            font-family: 'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif;
            font-weight: 500;
            font-size: 9.5px;
            line-height: 14px;
            letter-spacing: 3.1px;
            padding-left: 3.1px;
            color: rgba(244, 243, 248, 0.48);
            animation: rb-rise 0.72s 0.74s cubic-bezier(0.22, 1, 0.36, 1) both;
          }
          @keyframes rb-ring-in {
            from { opacity: 0; transform: scale(0.72); }
            to { opacity: 1; transform: scale(1); }
          }
          @keyframes rb-heart-in {
            from { opacity: 0; transform: scale(0.35); }
            to { opacity: 1; transform: scale(1); }
          }
          @keyframes rb-beat {
            0%, 100% { transform: scale(1); }
            9% { transform: scale(1.12); }
            22% { transform: scale(1); }
            31% { transform: scale(1.07); }
            44% { transform: scale(1); }
          }
          @keyframes rb-spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @keyframes rb-halo {
            0%, 100% { opacity: 0.55; transform: scale(0.96); }
            50% { opacity: 0.9; transform: scale(1.04); }
          }
          @keyframes rb-rise {
            from { opacity: 0; transform: translateY(14px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes rb-line-in {
            from { opacity: 0; transform: scaleX(0); }
            to { opacity: 1; transform: scaleX(1); }
          }
          @media (prefers-reduced-motion: reduce) {
            #rutinia-boot .rb-ring,
            #rutinia-boot .rb-halo,
            #rutinia-boot .rb-ring-svg,
            #rutinia-boot .rb-glint-svg,
            #rutinia-boot .rb-heart,
            #rutinia-boot .rb-heart svg,
            #rutinia-boot .rb-word,
            #rutinia-boot .rb-line,
            #rutinia-boot .rb-tag {
              animation: none !important;
            }
          }
        ` }} />

        <ScrollViewStyleReset />
      </head>
      <body>
        <div id="rutinia-boot" aria-hidden="true">
          <div className="rb-stage">
            <div className="rb-ring">
              <div className="rb-halo" />
              <svg
                className="rb-ring-svg"
                viewBox="0 0 200 200"
                xmlns="http://www.w3.org/2000/svg"
              >
                <defs>
                  <linearGradient
                    id="rb-metal"
                    x1="18"
                    y1="14"
                    x2="182"
                    y2="186"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop offset="0" stopColor="#FFE2C4" />
                    <stop offset="0.18" stopColor="#FFB577" />
                    <stop offset="0.36" stopColor="#F47732" />
                    <stop offset="0.52" stopColor="#8E3011" />
                    <stop offset="0.68" stopColor="#FFD0A8" />
                    <stop offset="0.84" stopColor="#B74616" />
                    <stop offset="1" stopColor="#67210C" />
                  </linearGradient>
                </defs>
                <circle
                  cx="100"
                  cy="100"
                  r="90"
                  fill="none"
                  stroke="url(#rb-metal)"
                  strokeWidth="13"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="92.3"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity="0.12"
                  strokeWidth="1.8"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="87.7"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity="0.08"
                  strokeWidth="1.8"
                />
              </svg>
              <svg
                className="rb-glint-svg"
                viewBox="0 0 200 200"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle
                  cx="100"
                  cy="100"
                  r="90"
                  fill="none"
                  stroke="#FFF1E3"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray="84 482"
                  opacity="0.82"
                />
              </svg>
              <div className="rb-heart">
                <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path
                    d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
                    fill="#FFFFFF"
                  />
                </svg>
              </div>
            </div>
            <div className="rb-word">RUTINIA</div>
            <div className="rb-line" />
            <div className="rb-tag">DISCIPLINA · PROGRESO</div>
          </div>
        </div>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__rutiniaIntroLista=function(){var e=document.getElementById('rutinia-boot');if(!e)return;e.classList.add('rb-out');setTimeout(function(){if(e.parentNode)e.parentNode.removeChild(e);},620);};`,
          }}
        />
      </body>
    </html>
  );
}
