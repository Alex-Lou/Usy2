package com.memocat.guard;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DeviceLabelTest {

    @Test
    void inAFewWords() {
        assertThat(DeviceLabel.of("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"))
                .isEqualTo("Chrome sur Android");
        assertThat(DeviceLabel.of("Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"))
                .isEqualTo("Appli Android");
        assertThat(DeviceLabel.of("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1"))
                .isEqualTo("Safari sur iOS");
        assertThat(DeviceLabel.of("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0"))
                .isEqualTo("Firefox sur Windows");
        assertThat(DeviceLabel.of("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"))
                .isEqualTo("Edge sur Windows");
        assertThat(DeviceLabel.of("okhttp/4.12.0")).isEqualTo("Appli Android");
        assertThat(DeviceLabel.of("curl/8.5.0")).isEqualTo("Robot (curl)");
        assertThat(DeviceLabel.of("python-requests/2.31")).isEqualTo("Robot (python)");
        assertThat(DeviceLabel.of("Mozilla/5.0 zgrab/0.x")).isEqualTo("Robot (zgrab)");
        assertThat(DeviceLabel.of(null)).isEqualTo("Inconnu");
        assertThat(DeviceLabel.of("")).isEqualTo("Inconnu");
    }
}
