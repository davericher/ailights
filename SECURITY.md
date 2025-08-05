# Security Policy

## Supported Versions

We actively support the following versions of AI Lights Controller:

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

We take security seriously. If you discover a security vulnerability, please follow these steps:

### 🔒 Private Disclosure

**DO NOT** create a public GitHub issue for security vulnerabilities.

Instead, please report security issues privately by:

1. **Email**: Send details to [security@ai-lights-controller.com](mailto:security@ai-lights-controller.com)
2. **GitHub Security Advisory**: Use GitHub's private vulnerability reporting feature
3. **Direct Contact**: Reach out to project maintainers directly

### 📝 What to Include

When reporting a vulnerability, please provide:

- **Description** of the vulnerability
- **Steps to reproduce** the issue
- **Potential impact** assessment
- **Suggested fix** (if you have one)
- **Your contact information** for follow-up

### ⏱️ Response Timeline

- **Initial Response**: Within 48 hours
- **Assessment**: Within 1 week
- **Fix & Release**: Depends on severity (critical: 24-72 hours, high: 1-2 weeks)

### 🏆 Recognition

We believe in recognizing security researchers who help keep our users safe:

- **Hall of Fame**: Security researchers will be listed in our security acknowledgments
- **CVE Attribution**: We'll work with you on proper CVE attribution if applicable
- **Responsible Disclosure**: We follow responsible disclosure practices

## Security Considerations

### 🔐 Authentication & Authorization

- **Home Assistant Tokens**: Long-lived access tokens are required
- **Environment Variables**: All sensitive data must be stored in `.env` files
- **No Hardcoded Credentials**: Never commit authentication data

### 🌐 Network Security

- **Local Network**: Designed for trusted local networks
- **HTTPS**: Use HTTPS in production environments
- **Firewall**: Restrict access to necessary ports only (default: 3000)

### 🏠 Smart Home Integration

- **Home Assistant Security**: Ensure your HA instance is properly secured
- **Entity Access**: Only grant access to necessary entities
- **Token Scope**: Use minimal necessary permissions

### 💻 Application Security

- **Input Validation**: All user inputs are validated
- **XSS Prevention**: Content Security Policy headers implemented
- **Dependency Updates**: Regular dependency audits and updates

## Common Security Issues

### ❌ What NOT to do:

1. **Expose .env files** in version control
2. **Share access tokens** publicly
3. **Run on public networks** without proper security
4. **Use default credentials** for any integrated services

### ✅ Best Practices:

1. **Use strong access tokens** with minimal permissions
2. **Keep dependencies updated** with `npm audit`
3. **Monitor logs** for suspicious activity
4. **Use HTTPS** in production
5. **Restrict network access** to trusted devices

## Security Updates

Security updates will be:

- **Clearly marked** in release notes
- **Prioritized** for immediate deployment
- **Documented** in CHANGELOG.md
- **Announced** through appropriate channels

## Third-Party Security

This application integrates with:

- **Home Assistant**: Follow HA security best practices
- **Ollama**: Ensure AI service is properly secured
- **Node.js**: Keep runtime updated

## Contact

For non-security questions about security practices:
- Create a GitHub issue with the `security` label
- Join our community discussions

For security vulnerabilities:
- Use private disclosure methods listed above

---

*Last updated: August 4, 2025*
