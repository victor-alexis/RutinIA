import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fuentes } from '../../constantes/colores';

/** Recupera la interfaz ante errores de renderizado sin borrar datos locales. */
export default class LimiteErrores extends Component<
  { children: ReactNode }, { fallo: boolean; intento: number }
> {
  state = { fallo: false, intento: 0 };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Interfaz] Error de renderizado', error, info.componentStack);
  }

  render() {
    if (!this.state.fallo) return <View key={this.state.intento} style={styles.contenedor}>{this.props.children}</View>;
    return (
      <View style={styles.fondo}>
        <Text style={styles.titulo}>No se pudo mostrar esta pantalla</Text>
        <Text style={styles.texto}>Tus datos guardados permanecen en el dispositivo y en tu cuenta.</Text>
        <Pressable accessibilityRole="button" style={styles.boton}
          onPress={() => this.setState((s) => ({ fallo: false, intento: s.intento + 1 }))}>
          <Text style={styles.accion}>Volver a intentar</Text>
        </Pressable>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  contenedor: { flex: 1 },
  fondo: { flex: 1, backgroundColor: '#080A0F', justifyContent: 'center', padding: 28, gap: 14 },
  titulo: { color: '#FFF', fontFamily: fuentes.bold, fontSize: 21 },
  texto: { color: '#B7C2D0', fontFamily: fuentes.medium, fontSize: 15 },
  boton: { backgroundColor: '#BCE8FF', borderRadius: 22, padding: 12, alignSelf: 'flex-start' },
  accion: { color: '#07151E', fontFamily: fuentes.bold },
});
