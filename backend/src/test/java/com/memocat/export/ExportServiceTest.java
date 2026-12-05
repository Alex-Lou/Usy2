package com.memocat.export;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ExportServiceTest {

    @Test
    void theGuardiansOwnToolsNeverLeaveInTheDownload() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(anyString(), eq(String.class)))
                .thenReturn(List.of("app_user", "asset", "calm", "chat_quiet", "message", "push_subscription", "sandbox_message", "vapid_key"));

        assertThat(new ExportService(jdbc).tables()).containsExactly("app_user", "asset", "message");
    }

    @Test
    void theSandboxsGifsStayOutOfTheAssetRows() {
        assertThat(ExportService.rowsOf("asset")).contains("not (exists (select 1 from sandbox_message s where s.asset_id = a.id)");
        assertThat(ExportService.rowsOf("message")).isEqualTo("select * from message");
    }
}
