package com.memocat.guard;

import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

import java.util.Properties;

/**
 * Sends the security mails to Ilya (MEMOCAT_REPORT_TO, in the server's .env, never in the code),
 * from securite@DOMAIN. Straight to the recipient's own mail server (its MX record: no third party
 * reads them), on port 25, encrypted (STARTTLS required, the server's certificate checked).
 * MEMOCAT_MAIL_HOST picks another server. Empty address: no mail, nothing else changes.
 */
@Component
public class SecurityMail {

    private static final Logger log = LoggerFactory.getLogger(SecurityMail.class);
    static final int TIMEOUT_MS = 15_000;

    private final String to;
    private final String domain;
    private final String host;
    private final int port;

    public SecurityMail(@Value("${memocat.report.to:}") String to,
                        @Value("${memocat.report.domain:}") String domain,
                        @Value("${memocat.report.host:}") String host,
                        @Value("${memocat.report.port:25}") int port) {
        this.to = to == null ? "" : to.trim();
        this.domain = domain == null ? "" : domain.trim();
        this.host = host == null ? "" : host.trim();
        this.port = port;
    }

    public boolean enabled() {
        return to.contains("@") && !domain.isBlank();
    }

    /** @return true once the recipient's server has taken it. Never throws: a failure is logged. */
    public boolean send(String subject, String text, String html) {
        if (!enabled()) {
            return false;
        }
        try {
            String server = host.isBlank() ? MxLookup.of(to.substring(to.indexOf('@') + 1)) : host;
            JavaMailSenderImpl sender = new JavaMailSenderImpl();
            sender.setHost(server);
            sender.setPort(port);
            sender.setDefaultEncoding("UTF-8");
            Properties p = sender.getJavaMailProperties();
            p.put("mail.smtp.starttls.enable", "true");
            p.put("mail.smtp.starttls.required", "true");
            p.put("mail.smtp.ssl.checkserveridentity", "true");
            p.put("mail.smtp.localhost", domain);
            p.put("mail.smtp.connectiontimeout", String.valueOf(TIMEOUT_MS));
            p.put("mail.smtp.timeout", String.valueOf(TIMEOUT_MS));
            p.put("mail.smtp.writetimeout", String.valueOf(TIMEOUT_MS));

            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(new InternetAddress("securite@" + domain, "MemoCat · Sécurité", "UTF-8"));
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(text, html);
            sender.send(message);
            log.info("Security mail handed over to {}", server);
            return true;
        } catch (Exception e) {
            log.warn("Security mail not sent: {}", e.getMessage());
            return false;
        }
    }
}
