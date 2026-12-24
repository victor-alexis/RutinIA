import { useCallback, useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
  Outfit_900Black,
} from '@expo-google-fonts/outfit';
import { BodoniModa_700Bold } from '@expo-google-fonts/bodoni-moda';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans';
import { Ionicons } from '@expo/vector-icons';
import { AppState, View, Platform, StatusBar as RNStatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { inicializarCuentas } from '../servicios/cuentas';
import { sincronizarColaOffline } from '../utilidades/colaOfflineSesiones';

import ConfirmModalGlobal from '../componentes/modales/ConfirmModalGlobal';
import { IntroRutinia } from '../componentes/comunes/IntroRutinia';
import LimiteErrores from '../componentes/comunes/LimiteErrores';

import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  const [cuentasListas, setCuentasListas] = useState(false);
  const [introTerminada, setIntroTerminada] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      RNStatusBar.setBarStyle('light-content', true);
    }
  }, []);

  // La sesión y el espacio de nombres de las cachés deben estar resueltos antes
  // de montar cualquier pantalla que consulte datos.
  useEffect(() => {
    let activo = true;
    inicializarCuentas()
      .catch((err) => console.warn('No se pudo inicializar la sesión:', err))
      .finally(() => {
        if (activo) {
          setCuentasListas(true);
          void sincronizarColaOffline();
        }
      });
    return () => {
      activo = false;
    };
  }, []);

  // Reintentar sesiones offline al volver a la app o recuperar conexión en Web.
  useEffect(() => {
    if (!cuentasListas) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const alConectar = () => {
        void sincronizarColaOffline();
      };
      window.addEventListener('online', alConectar);
      return () => window.removeEventListener('online', alConectar);
    }
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        void sincronizarColaOffline();
      }
    });
    return () => sub.remove();
  }, [cuentasListas]);

  const [fontsLoaded, fontsError] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
    Outfit_900Black,
    BodoniModa_700Bold,
    DMSans_400Regular,
    CinzelDecorative_400Regular: require('../../assets/fonts/CinzelDecorative-Regular.ttf'),
    CinzelDecorative_700Bold: require('../../assets/fonts/CinzelDecorative-Bold.ttf'),
    CinzelDecorative_900Black: require('../../assets/fonts/CinzelDecorative-Black.ttf'),
    ...Ionicons.font,
  });

  useEffect(() => {
    // Inyectar fuente de iconos Ionicons en la web si no está cargada
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'expo-vector-icons-ionicons';
      if (!document.getElementById(styleId)) {
        try {
          const iconFont = require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf');
          const fontUrl =
            typeof iconFont === 'string'
              ? iconFont
              : iconFont?.uri ||
                iconFont?.default ||
                'https://cdnjs.cloudflare.com/ajax/libs/ionicons/5.5.2/fonts/ionicons.ttf';
          const style = document.createElement('style');
          style.id = styleId;
          style.type = 'text/css';
          style.appendChild(
            document.createTextNode(
              `@font-face { font-family: 'Ionicons'; src: url('${fontUrl}') format('truetype'); }`
            )
          );
          document.head.appendChild(style);
        } catch (e) {
          console.warn('No se pudo inyectar la fuente Ionicons en web:', e);
        }
      }


      // Bloquear scroll elástico de la ventana en iOS Safari (PWA y navegador)
      const preventElasticScroll = (e: TouchEvent) => {
        if (e.target === document.body || e.target === document.documentElement) {
          e.preventDefault();
        }
      };
      document.addEventListener('touchmove', preventElasticScroll, { passive: false });
      return () => {
        document.removeEventListener('touchmove', preventElasticScroll);
      };
    }
  }, []);

  const appLista = (fontsLoaded || fontsError) && cuentasListas;
  const alTerminarIntro = useCallback(() => setIntroTerminada(true), []);

  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: '#040507' }}>
      <View style={{ flex: 1, width: '100%', height: '100%', backgroundColor: '#040507', overflow: 'hidden' }}>
        {appLista ? (
          <LimiteErrores>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#040507' } }}>
              <Stack.Screen name="(tabs)" />
            </Stack>
            <ConfirmModalGlobal />
          </LimiteErrores>
        ) : null}
        {!introTerminada ? (
          <IntroRutinia lista={appLista} onTerminada={alTerminarIntro} />
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

