import { createApp } from 'vue';
import App from './App.vue';
// styles/index.css 必须排在 App.vue 之后：模块按 import 顺序求值，
// 这样我们自定义的 Element Plus 主题覆盖才会落在按需注入的组件样式之后。
import './styles/index.css';

createApp(App).mount('#app');
